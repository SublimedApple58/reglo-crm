// Riconosce le istruzioni SQL che scrivono. I valori viaggiano come parametri ($1…), quindi nel testo
// c'è solo SQL e il testo scritto dagli utenti non può confondere il controllo.
const WRITE = /\b(insert\s+into|update\s+(only\s+)?["\w]|delete\s+from|merge\s+into|truncate|create\s|alter\s|drop\s)/i

export function isWriteSql(text: string) {
  // «FOR UPDATE» blocca le righe ma non le cambia
  return WRITE.test(text.replace(/\bfor\s+(no\s+key\s+)?update\b/gi, ""))
}
