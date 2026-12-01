// lib/bracket.js  SERVER ONLY.
import { admin } from './supabaseAdmin';

const SELL_ORDER_KINDS = ['LIMIT_SELL', 'STOP_LOSS', 'TAKE_PROFIT'];

// Adds the two linked sell orders. createdAt = when the buy happened (price watching starts there).
export async function createBracket({ userId, sym, qty, stop, target, createdAt }) {
  const row = {
    user_id: userId,
    sym,
    qty,
    oco_group: globalThis.crypto.randomUUID(),
    ...(createdAt ? { created_at: createdAt } : {}),
  };
  const { error } = await admin.from('pending_orders').insert([
    { ...row, kind: 'STOP_LOSS', trigger_price: stop },
    { ...row, kind: 'TAKE_PROFIT', trigger_price: target },
  ]);
  if (error) throw error;
}

// Closes the other orders of a bracket.
export async function cancelBracket(userId, group, note) {
  const { error } = await admin
    .from('pending_orders')
    .update({ status: 'CANCELLED', note, closed_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('oco_group', group)
    .eq('status', 'OPEN');
  if (error) throw error;
}

// After a sale: if nothing is left to sell, the waiting sell orders are cancelled.
export async function cancelSellOrdersIfEmpty(userId, sym) {
  const { data: left, error } = await admin
    .from('user_holdings').select('shares').eq('user_id', userId).eq('sym', sym).maybeSingle();
  if (error) throw error;
  if (left && Number(left.shares) > 0) return;
  await admin
    .from('pending_orders')
    .update({ status: 'CANCELLED', note: 'Position closed', closed_at: new Date().toISOString() })
    .eq('user_id', userId).eq('sym', sym).eq('status', 'OPEN')
    .in('kind', SELL_ORDER_KINDS);
}
