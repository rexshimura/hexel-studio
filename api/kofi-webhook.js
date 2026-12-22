import crypto from 'node:crypto'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const MAX_TOKENS = 10_000_000

// Approximate FX rates to PHP for fallback calculations when a buyer pays in non-PHP currency
const CURRENCY_TO_PHP = {
  PHP: 1,
  USD: 58,
  EUR: 63,
  GBP: 74,
  AUD: 38,
  CAD: 42,
  SGD: 43,
  JPY: 0.39,
}

function getAdminDb() {
  if (getApps().length === 0) {
    const rawKey = (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '').trim()
    if (!rawKey) {
      throw new Error('Missing FIREBASE_SERVICE_ACCOUNT_KEY env var')
    }
    const serviceAccount = JSON.parse(rawKey)
    initializeApp({ credential: cert(serviceAccount) })
  }
  return getFirestore()
}

function safeTokenEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8')
  const bufB = Buffer.from(String(b || ''), 'utf8')
  if (bufA.length === 0 || bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function parseKofiBody(req) {
  if (!req.body) return null
  if (typeof req.body === 'object') {
    if (typeof req.body.data === 'string') {
      return JSON.parse(req.body.data)
    }
    return req.body
  }
  if (typeof req.body === 'string') {
    const trimmed = req.body.trim()
    if (trimmed.startsWith('data=')) {
      const params = new URLSearchParams(trimmed)
      const dataStr = params.get('data')
      return dataStr ? JSON.parse(dataStr) : null
    }
    return JSON.parse(trimmed)
  }
  return null
}

function calculateTokensFromAmount(amountNum, currency) {
  const code = String(currency || 'PHP').toUpperCase()
  const fx = CURRENCY_TO_PHP[code] ?? 1
  const phpAmount = amountNum * fx

  // Exact pack tier matching (allows small rounding variance for USD/FX payments)
  if (phpAmount >= 640 && phpAmount <= 710) return { tokens: 4100, packName: 'Collector Pack' }
  if (phpAmount >= 320 && phpAmount <= 370) return { tokens: 1700, packName: 'Studio Pack' }
  if (phpAmount >= 155 && phpAmount <= 190) return { tokens: 650, packName: 'Creator Pack' }
  if (phpAmount >= 92 && phpAmount <= 118) return { tokens: 300, packName: 'Starter Pack' }

  // Fallback proportional rate anchored at 300 tokens = ₱100 (3 tokens per ₱1)
  const scaled = Math.max(0, Math.round(phpAmount * 3))
  return { tokens: scaled, packName: `${scaled.toLocaleString()} Hex Tokens` }
}

async function resolveRecipientUid(db, payload) {
  const msg = String(payload.message || '')
  // 1. Check explicit `uid:<UID>` or Firebase UID-shaped token in message
  const explicitMatch = /uid[:=\s]+([A-Za-z0-9]{20,40})/i.exec(msg)
  if (explicitMatch) {
    const candidate = explicitMatch[1]
    const snap = await db.collection('users').doc(candidate).get()
    if (snap.exists) return candidate
  }

  const tokens = msg.match(/\b[A-Za-z0-9]{24,36}\b/g) || []
  for (const candidate of tokens) {
    const snap = await db.collection('users').doc(candidate).get()
    if (snap.exists) return candidate
  }

  // 2. Fallback: match buyer email against users collection
  const email = String(payload.email || '').trim().toLowerCase()
  if (email) {
    const q = await db.collection('users').where('email', '==', email).limit(1).get()
    if (!q.empty) return q.docs[0].id
  }

  return null
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const expectedToken = (process.env.KOFI_VERIFICATION_TOKEN || '').trim()
  if (!expectedToken) {
    return res.status(500).json({ error: 'Webhook verification token not configured' })
  }

  let payload
  try {
    payload = parseKofiBody(req)
  } catch {
    return res.status(400).json({ error: 'Invalid webhook payload' })
  }

  if (!payload || !safeTokenEquals(payload.verification_token, expectedToken)) {
    return res.status(401).json({ error: 'Invalid verification token' })
  }

  const txId = String(payload.kofi_transaction_id || payload.message_id || '').trim()
  if (!txId) {
    return res.status(400).json({ error: 'Missing transaction ID' })
  }

  const amountNum = Number(payload.amount)
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    return res.status(200).json({ ok: true, skipped: 'non-positive amount' })
  }

  try {
    const db = getAdminDb()
    const txRef = db.collection('processedKofiTransactions').doc(txId)
    const { tokens, packName } = calculateTokensFromAmount(amountNum, payload.currency)
    if (tokens <= 0) {
      return res.status(200).json({ ok: true, skipped: 'zero tokens' })
    }

    const uid = await resolveRecipientUid(db, payload)
    const now = Date.now()

    if (!uid) {
      await db.collection('unmatchedKofiPayments').doc(txId).set(
        {
          txId,
          email: String(payload.email || ''),
          fromName: String(payload.from_name || ''),
          message: String(payload.message || ''),
          amount: amountNum,
          currency: String(payload.currency || ''),
          tokens,
          packName,
          createdAt: now,
        },
        { merge: true }
      )
      return res.status(200).json({ ok: true, matched: false })
    }

    const result = await db.runTransaction(async (t) => {
      const existingTx = await t.get(txRef)
      if (existingTx.exists) {
        return { duplicate: true }
      }

      const userRef = db.collection('users').doc(uid)
      const userSnap = await t.get(userRef)
      if (!userSnap.exists) {
        return { missingUser: true }
      }

      const currentTokens =
        typeof userSnap.data()?.hexTokens === 'number' && Number.isFinite(userSnap.data().hexTokens)
          ? Math.max(0, Math.floor(userSnap.data().hexTokens))
          : 0
      const nextTokens = Math.min(MAX_TOKENS, currentTokens + tokens)

      t.set(txRef, {
        txId,
        uid,
        amount: amountNum,
        currency: String(payload.currency || ''),
        tokens,
        packName,
        email: String(payload.email || ''),
        processedAt: now,
      })

      t.update(userRef, {
        hexTokens: nextTokens,
      })

      const notifRef = userRef.collection('notifications').doc()
      t.set(notifRef, {
        type: 'gift',
        actorUid: 'system',
        actorName: 'Hexel',
        actorPhotoURL: '',
        commentPreview: `Thank you for purchasing ${packName}!`,
        read: false,
        createdAt: now,
        giftKind: 'tokens',
        giftName: `${tokens.toLocaleString()} Hex Tokens`,
        giftAmount: tokens,
        giftItemId: '',
        giftItemKey: '',
        giftClaimed: true,
      })

      return { duplicate: false, nextTokens }
    })

    return res.status(200).json({ ok: true, ...result })
  } catch (err) {
    console.error('Ko-fi webhook error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
