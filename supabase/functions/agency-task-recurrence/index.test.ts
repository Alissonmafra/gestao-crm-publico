// Testes da lógica pura de auto-distribuição (sem rede/banco). Roda com:
//   deno test supabase/functions/agency-task-recurrence/index.test.ts
import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { mondayOfWeek, weightedPickDay, businessDaysOfMonth } from "./index.ts";

Deno.test("mondayOfWeek - já é segunda", () => {
  assertEquals(mondayOfWeek(new Date(2026, 10, 23)).getDate(), 23); // 23/11/2026 é segunda
});

Deno.test("mondayOfWeek - domingo volta pra segunda anterior", () => {
  assertEquals(mondayOfWeek(new Date(2026, 10, 29)).getDate(), 23); // 29/11/2026 é domingo
});

Deno.test("weightedPickDay - dia sem carga nenhuma é sempre escolhido se os outros estão cheios", () => {
  const loadByDay = { 1: 10, 2: 10, 3: 10, 4: 10 }; // dia 5 sem carga
  const chosen = weightedPickDay([1, 2, 3, 4, 5], loadByDay, () => 0.999);
  assertEquals(chosen, 5);
});

Deno.test("weightedPickDay - sem dados de carga, sorteio cai dentro do conjunto de dias", () => {
  for (const r of [0, 0.3, 0.6, 0.99]) {
    const chosen = weightedPickDay([1, 2, 3, 4, 5], {}, () => r);
    if (chosen < 1 || chosen > 5) throw new Error(`dia fora do esperado: ${chosen}`);
  }
});

Deno.test("businessDaysOfMonth - novembro/2026 a partir do dia 1, sem sábado/domingo", () => {
  const days = businessDaysOfMonth(2026, 10, 1); // mês 0-indexed: 10 = novembro
  for (const d of days) {
    const dow = new Date(2026, 10, d).getDay();
    if (dow === 0 || dow === 6) throw new Error(`dia ${d} é fim de semana`);
  }
});

Deno.test("businessDaysOfMonth - respeita fromDay (não inclui dias já passados)", () => {
  const days = businessDaysOfMonth(2026, 10, 20);
  if (days.some((d) => d < 20)) throw new Error("incluiu dia antes de fromDay");
});
