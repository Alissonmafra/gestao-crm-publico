// Referências/metas oficiais do funil.

export const TARGETS = {
  ctr: 0.007, // 0,70%
  connect: 0.8,
  txConvLeads: 0.3,
  pctLeadsQualif: 0.3,
  comparecimento: 0.7,
  txConvVendas: 0.25, // aplicar a pitchToVenda quando pitch existir no período
  // r1ToPitch: sem meta oficial — exibir neutro
} as const;

export const NO_SHOW = {
  healthy: 0.2, // ≤20% saudável
  alert: 0.3, // >30% alerta
} as const;

/** CustoRR ideal ≤ 25% do CAC. */
export const CUSTO_RR_MAX_PCT_CAC = 0.25;
/** CAC ideal ≤ 20% do ticket. */
export const CAC_MAX_PCT_TICKET = 0.2;
