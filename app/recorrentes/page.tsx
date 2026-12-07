import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteRecurringExpense, markRecurringExpensePaid, saveRecurringExpense } from "./actions";

type Props = { searchParams: Promise<{ error?: string; saved?: string; paid?: string; deleted?: string; alreadyPaid?: string }> };
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default async function RecurringExpensesPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { data: expenses } = await supabase.from("recurring_expenses")
    .select("id,owner_user_id,description,amount,due_day,visibility,status,notes")
    .eq("couple_id", membership.couple_id).order("due_day", { ascending: true });
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7) + "-01";
  const expenseIds = (expenses ?? []).map(item => item.id);
  const { data: payments } = expenseIds.length
    ? await supabase.from("recurring_expense_payments").select("recurring_expense_id").eq("couple_id", membership.couple_id).eq("period_start", month).in("recurring_expense_id", expenseIds)
    : { data: [] as { recurring_expense_id: string }[] };
  const paidIds = new Set((payments ?? []).map(item => item.recurring_expense_id));
  return <main className="transactions-page"><section className="transactions-wrap">
    <a className="auth-brand" href="/"><span className="brand-mark">N</span> nosso <b>dinheiro</b></a>
    <div className="transactions-heading"><div><div className="couple-kicker">ORGANIZAÇÃO FINANCEIRA</div><h1>Despesas recorrentes</h1><p>Cadastre e atualize contas que se repetem todos os meses.</p></div><a className="transactions-back" href="/lancamentos">← Lançamentos</a></div>
    {params.error && <div className="auth-alert error">{params.error === "dados-invalidos" ? "Confira os campos informados." : params.error === "nao-foi-possivel-excluir" ? "Não foi possível excluir esta conta." : "Não foi possível salvar. Tente novamente."}</div>}
    {params.saved && <div className="auth-alert success">Despesa recorrente salva com sucesso.</div>}
    {params.paid && <div className="auth-alert success">Pagamento registrado no histórico de lançamentos e nos totais do Dashboard.</div>}
    {params.alreadyPaid && <div className="auth-alert success">Esta despesa já foi paga neste mês. Nenhum lançamento duplicado foi criado.</div>}
    {params.deleted && <div className="auth-alert success">Conta recorrente excluída com sucesso.</div>}
    <div className="transactions-layout">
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
      <section className="couple-box transactions-list-box"><div className="couple-box-label">CONTAS CADASTRADAS</div><h2>Gerenciar recorrências</h2>
        {!expenses?.length ? <p className="empty-transactions">Nenhuma despesa recorrente cadastrada ainda.</p> :
          <div className="real-transactions">{expenses.map(item => <article className="real-transaction" key={item.id} style={{ alignItems: "flex-start" }}>
            <div className="real-transaction-icon expense">↻</div>
            <div className="real-transaction-info" style={{ flex: 1, minWidth: 0 }}>
              <strong>{item.description}</strong><span>{money.format(Number(item.amount))} · Vence todo dia {item.due_day} · {item.visibility === "private" ? "Privada" : "Compartilhada"} · {item.status === "active" ? "Ativa" : item.status === "paused" ? "Pausada" : "Cancelada"}</span>
              {item.status === "active" && (item.visibility === "shared" || item.owner_user_id === user.id) && <div style={{ marginTop: 10 }}>
                {paidIds.has(item.id) ? <div className="auth-alert success">✓ Pago neste mês</div> : <form action={markRecurringExpensePaid}><input type="hidden" name="id" value={item.id} /><button className="auth-submit" type="submit">Marcar despesa deste mês como paga <span>✓</span></button></form>}
              </div>}
              {item.owner_user_id === user.id ? <><div className="couple-box-label" style={{ marginTop: 16 }}>EDITAR DESPESA</div><form action={saveRecurringExpense} className="auth-form transaction-form" style={{ marginTop: 14 }}>
                <input type="hidden" name="id" value={item.id} />
                <label>Descrição</label><input name="description" defaultValue={item.description} maxLength={160} required />
                <label>Valor mensal (R$)</label><input name="amount" type="number" min="0.01" step="0.01" defaultValue={Number(item.amount)} required />
                <label>Dia do vencimento</label><input name="due_day" type="number" min="1" max="31" defaultValue={item.due_day} required />
                <label>Privacidade</label><select name="visibility" defaultValue={item.visibility}><option value="shared">Compartilhada</option><option value="private">Somente eu</option></select>
                <label>Situação</label><select name="status" defaultValue={item.status}><option value="active">Ativa</option><option value="paused">Pausada</option><option value="cancelled">Cancelada</option></select>
                <label>Observações</label><textarea name="notes" rows={2} defaultValue={item.notes ?? ""} />
                <button className="auth-submit" type="submit">Salvar alterações <span>→</span></button>
              </form><form action={deleteRecurringExpense} style={{ marginTop: 10 }}><input type="hidden" name="id" value={item.id} /><button type="submit" className="transactions-back" style={{ cursor: "pointer", border: "1px solid rgba(255,100,100,.35)", color: "#ff8585", background: "transparent" }}>Excluir conta recorrente</button></form></> : <p>Esta recorrência foi cadastrada pela outra pessoa e só pode ser alterada por ela.</p>}
            </div>
          </article>)}</div>}
      </section>
    </div>
  </section></main>;
}
