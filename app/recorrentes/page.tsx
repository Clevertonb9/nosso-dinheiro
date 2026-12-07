import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveRecurringExpense } from "./actions";

type Props = { searchParams: Promise<{ error?: string; saved?: string }> };

export default async function RecurringExpensesPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");

  return <main className="transactions-page"><section className="transactions-wrap">
    <a className="auth-brand" href="/"><span className="brand-mark">N</span> nosso <b>dinheiro</b></a>
    <div className="transactions-heading"><div><div className="couple-kicker">ORGANIZAÇÃO FINANCEIRA</div><h1>Despesas recorrentes</h1><p>Cadastre contas que se repetem todos os meses.</p></div><a className="transactions-back" href="/lancamentos">← Lançamentos</a></div>
    {params.error && <div className="auth-alert error">{params.error === "dados-invalidos" ? "Confira os campos informados." : "Não foi possível salvar. Tente novamente."}</div>}
    {params.saved && <div className="auth-alert success">Despesa recorrente salva com sucesso.</div>}
    <div className="transactions-layout" style={{ gridTemplateColumns: "1fr" }}>
      <section className="couple-box"><div className="couple-box-label">NOVA DESPESA</div><h2>Adicionar recorrência</h2>
        <form action={saveRecurringExpense} className="auth-form transaction-form">
          <label htmlFor="new-description">Descrição</label><input id="new-description" name="description" placeholder="Ex.: Aluguel, internet, academia" maxLength={160} required />
          <label htmlFor="new-amount">Valor mensal (R$)</label><input id="new-amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required />
          <label htmlFor="new-due">Dia do vencimento</label><input id="new-due" name="due_day" type="number" min="1" max="31" defaultValue="10" required />
          <label htmlFor="new-visibility">Privacidade</label><select id="new-visibility" name="visibility" defaultValue="shared"><option value="shared">Compartilhada</option><option value="private">Somente eu</option></select>
          <label htmlFor="new-notes">Observações (opcional)</label><textarea id="new-notes" name="notes" rows={2} />
          <input type="hidden" name="status" value="active" />
          <button className="auth-submit" type="submit">Salvar recorrência <span>→</span></button>
        </form>
      </section>
    </div>
  </section></main>;
}
