// lib/simAccount.js  SERVER ONLY.
import { admin } from './supabaseAdmin';
import { blockedByOrders } from './reservations';
import { disciplineStreak } from './discipline';

export async function blockedCashFor(userId) {
  const { data, error } = await admin
    .from('pending_orders')
    .select('sym, kind, qty, trigger_price')
    .eq('user_id', userId)
    .eq('status', 'OPEN')
    .eq('kind', 'LIMIT_BUY');
  if (error) throw error;
  return blockedByOrders(data);
}

export async function availableCashFor(userId) {
  const { data, error } = await admin.from('profiles').select('wallet_balance').eq('id', userId).single();
  if (error) throw error;
  const free = Number(data.wallet_balance) - (await blockedCashFor(userId));
  return Math.round(free * 100) / 100;
}

export async function disciplineFor(userId) {
  const { data, error } = await admin
    .from('trade_history')
    .select('kind')
    .eq('user_id', userId)
    .eq('side', 'SELL')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return disciplineStreak(data);
}
