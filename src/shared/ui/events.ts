/** Barramento simples para avisar as telas que os dados mudaram (ex.: após importar backup). */
type Listener = () => void | Promise<void>;
const listeners = new Set<Listener>();

export function onDataChanged(listener: Listener): void {
  listeners.add(listener);
}

export async function notifyDataChanged(): Promise<void> {
  await Promise.all([...listeners].map((l) => l()));
}
