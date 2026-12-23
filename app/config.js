/* Endereço do banco e chaves PÚBLICAS (feitas para ficar na página: sem login elas não leem nada). */
window.CFG = {
  url: 'https://okbbxwvwvvqyslngeqfp.supabase.co',
  chave: 'sb_publishable_5UCn2Qfa-92SsUCthyPJWw_BCIr_Bf0',
  vapid: 'BKcr2Gs6Iuwz0kSBdOjnslPl3UKXO0KPkqZz2Xw7l4K5510ydljUXQRocm-4Mz_FMBD7YH4J534GDPhc-08f2zY'
};
if (location.hostname === 'localhost') window.CFG.url = location.origin + '/falso';
