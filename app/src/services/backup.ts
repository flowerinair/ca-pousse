/** Encrypted backup of the journal and received coins (file kept by the user). */
import { getEncrypted, putEncrypted } from './db';
import { listFinds, saveFind, type Find } from './journal';
import { seal, unseal, type SharedCoin } from './vault';

export interface ReceivedCoin extends SharedCoin {
  id: string;
  receivedAt: string;
}

export async function listReceivedCoins(): Promise<ReceivedCoin[]> {
  return ((await getEncrypted<ReceivedCoin[]>('kv', 'receivedCoins')) ?? []).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

export async function saveReceivedCoin(c: SharedCoin): Promise<void> {
  const all = await listReceivedCoins();
  if (all.some((x) => Math.abs(x.lat - c.lat) < 1e-5 && Math.abs(x.lon - c.lon) < 1e-5)) return;
  await putEncrypted('kv', 'receivedCoins', [...all, { ...c, id: `${Date.now().toString(36)}`, receivedAt: new Date().toISOString() }]);
}

export async function deleteReceivedCoin(id: string): Promise<void> {
  await putEncrypted('kv', 'receivedCoins', (await listReceivedCoins()).filter((c) => c.id !== id));
}

interface BackupContent {
  app: 'ca-pousse';
  version: 1;
  savedAt: string;
  finds: Find[];
  receivedCoins: ReceivedCoin[];
}

export async function makeBackup(password: string): Promise<string> {
  const content: BackupContent = { app: 'ca-pousse', version: 1, savedAt: new Date().toISOString(), finds: await listFinds(), receivedCoins: await listReceivedCoins() };
  return seal(content, password);
}

/** Restores without deleting anything: adds the finds and coins that are not on the phone yet. */
export async function restoreBackup(sealed: string, password: string): Promise<{ finds: number; coins: number }> {
  const b = await unseal<BackupContent>(sealed, password);
  if (b.app !== 'ca-pousse' || !Array.isArray(b.finds)) throw new Error('Fichier de sauvegarde non reconnu.');
  const have = new Set((await listFinds()).map((f) => f.id));
  let finds = 0;
  for (const f of b.finds) {
    if (have.has(f.id)) continue;
    await saveFind(f);
    finds++;
  }
  let coins = 0;
  const before = (await listReceivedCoins()).length;
  for (const c of b.receivedCoins ?? []) await saveReceivedCoin(c);
  coins = (await listReceivedCoins()).length - before;
  return { finds, coins };
}
