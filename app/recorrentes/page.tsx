import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveRecurringExpense, markRecurringExpensePaid } from "./actions";

type Props = { searchParams: Promise<{ error?: string; saved?: string; paid?: string; alreadyPaid?: string }> };

export default async function RecurringExpensesPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");

  const { data: recurringRows } = await supabase.from("recurring_expenses").select("id,description,amount,due_day,frequency,status,visibility,starts_on,ends_on,max_occurrences").eq("couple_id",membership.couple_id).order("due_day");
  const { data: rows } = await supabase.from("financial_transactions")
    .select("id,kind,description,amount,occurred_on,status,visibility,notes")
    .eq("couple_id", membership.couple_id)
    .not("recurring_expense_id", "is", null)
    .order("occurred_on", { ascending: false })
    .limit(50);

  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  return <main className="transactions-page"><section className="transactions-wrap">
    <a className="auth-brand" href="/"><span className="brand-mark">N</span> nosso <b>dinheiro</b></a>
    <div className="transactions-heading"><div><div className="couple-kicker">ORGANIZAÇÃO FINANCEIRA</div><h1>Despesas recorrentes</h1><p>Cadastre contas que se repetem todos os meses.</p></div><a className="transactions-back" href="/lancamentos">← Lançamentos</a></div>
    {params.error && <div className="auth-alert error">{params.error === "dados-invalidos" ? "Confira os campos informados." : "Não foi possível salvar. Tente novamente."}</div>}
    {params.saved && <div className="auth-alert success">Despesa recorrente salva com sucesso.</div>}{params.paid && <div className="auth-alert success">Despesa marcada como paga. O saldo e o gráfico foram atualizados.</div>}{params.alreadyPaid && <div className="auth-alert success">Esta despesa já estava marcada como paga neste mês.</div>}
    <div className="transactions-layout">
      <section className="couple-box"><div className="couple-box-label">NOVA DESPESA</div><h2>Adicionar recorrência</h2>
        <form action={saveRecurringExpense} className="auth-form transaction-form">
          <label htmlFor="new-description">Descrição</label><input id="new-description" name="description" placeholder="Ex.: Aluguel, internet, academia" maxLength={160} required />
          <label htmlFor="new-amount">Valor mensal (R$)</label><input id="new-amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required />
          <label htmlFor="new-due">Dia do vencimento</label><input id="new-due" name="due_day" type="number" min="1" max="31" defaultValue="10" required />
          <label htmlFor="frequency">Frequência</label><select id="frequency" name="frequency" defaultValue="monthly"><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select>
          <label htmlFor="starts-on">Começa em</label><input id="starts-on" name="starts_on" type="date" defaultValue={new Date().toISOString().slice(0,10)} required />
          <label htmlFor="ends-on">Até quando (data final opcional)</label><input id="ends-on" name="ends_on" type="date" />
          <label htmlFor="max-occurrences">Ou limitar quantidade de repetições</label><input id="max-occurrences" name="max_occurrences" type="number" min="1" placeholder="Sem limite" />
          <label htmlFor="new-visibility">Privacidade</label><select id="new-visibility" name="visibility" defaultValue="shared"><option value="shared">Compartilhada</option><option value="private">Somente eu</option></select>
          <label htmlFor="new-notes">Observações (opcional)</label><textarea id="new-notes" name="notes" rows={2} />
          <input type="hidden" name="status" value="active" />
          <button className="auth-submit" type="submit">Salvar recorrência <span>→</span></button>
        </form>
      </section>
      <section className="couple-box transactions-list-box">
        <div className="couple-box-label">HISTÓRICO RECENTE</div><h2>Movimentações</h2>
        {!rows?.length ? <p className="empty-transactions">Ainda não existem despesas recorrentes no histórico. Cadastre a primeira ao lado.</p> :
          <div className="real-transactions">{rows.map((item) => <article className="real-transaction" key={item.id}>
            <div className="real-transaction-icon expense">↘</div>
            <div className="real-transaction-info">
              <strong>{item.description}</strong>
              <span>{new Date(item.occurred_on + "T12:00:00").toLocaleDateString("pt-BR")} · {item.visibility === "private" ? "Privado" : "Compartilhado"} · {item.status === "paid" ? "Concluído" : "Pendente"}</span>
              {item.notes && <small>{item.notes}</small>}
            </div>
            <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:8}}><strong className="real-transaction-value expense">− {money.format(Number(item.amount))}</strong>{item.status === "pending" && <form action={markRecurringExpensePaid}><input type="hidden" name="id" value={item.id} /><button type="submit" className="transactions-back" style={{cursor:"pointer",border:"1px solid rgba(100,220,160,.35)",color:"#7fe0ad",background:"transparent"}}>Marcar como paga</button></form>}</div>
          </article>)}</div>}
      </section>
    </div>
  </section></main>;
}
