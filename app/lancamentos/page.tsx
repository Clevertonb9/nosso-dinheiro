import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createTransaction, deleteTransaction, markTransactionPaid } from "./actions";

type Props = { searchParams: Promise<{ error?: string; saved?: string; deleted?: string; paid?: string; tipo?: string; modo?: string }> };
const errors: Record<string,string> = {
  "dados-invalidos": "Confira os campos. O valor deve ser maior que zero.",
  "nao-foi-possivel-salvar": "Não foi possível salvar. Verifique sua conexão e tente novamente.",
  "nao-foi-possivel-excluir": "Não foi possível excluir este lançamento.",
  "nao-foi-possivel-atualizar": "Não foi possível atualizar o pagamento.",
};
const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});

export default async function TransactionsPage({searchParams}:Props) {
  const params=await searchParams;
  const salaryMode = params.tipo === "salario";
  const chooserMode = !salaryMode && !params.tipo && !params.modo;
  const fixedKind = salaryMode || params.tipo === "receita" ? "income" : params.modo === "avulso" ? "expense" : null;
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:membership}=await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if(!membership) redirect("/casal");

  const {data:rows}=await supabase.from("financial_transactions")
    .select("id,kind,description,amount,occurred_on,status,visibility,notes")
    .eq("couple_id",membership.couple_id)
    .order("occurred_on",{ascending:false}).limit(50);

  return <main className="transactions-page">
    <section className="transactions-wrap">
      <a className="auth-brand" href="/"><span className="brand-mark">N</span> nosso <b>dinheiro</b></a>
      <div className="transactions-heading">
        <div><div className="couple-kicker">CONTROLE FINANCEIRO</div><h1>{chooserMode ? "Adicionar lançamento" : "Lançamentos"}</h1><p>{chooserMode ? "Escolha como deseja registrar sua despesa ou receita." : salaryMode ? "Registre seu salário individual." : fixedKind === "income" ? "Cadastre somente receitas." : "Cadastre somente despesas avulsas."}</p></div>
        <a className="transactions-back" href="/">← Dashboard</a>
      </div>
      {params.error && <div className="auth-alert error">{errors[params.error] ?? "Ocorreu um erro."}</div>}
      {params.saved && <div className="auth-alert success">Lançamento salvo com sucesso.</div>}
      {params.deleted && <div className="auth-alert success">Lançamento excluído com sucesso.</div>}
      {params.paid && <div className="auth-alert success">Despesa marcada como paga. O saldo e o gráfico foram atualizados.</div>}
      <div className="transactions-layout">
        {chooserMode ? <section className="couple-box">
          <div className="couple-box-label">COMO DESEJA ADICIONAR?</div><h2>Escolha o tipo de despesa</h2>
          <div className="quick-actions" style={{ display: "grid", gap: 12, marginTop: 20 }}>
            <a className="quick-action" href="/lancamentos?modo=avulso"><span>－</span><div><strong>Despesa avulsa</strong><small>Um gasto único, sem repetição mensal.</small></div></a>
            <a className="quick-action" href="/recorrentes"><span>↻</span><div><strong>Despesa recorrente</strong><small>Contas que se repetem todos os meses.</small></div></a>
            <a className="quick-action" href="/lancamentos?tipo=receita"><span>＋</span><div><strong>Adicionar receita</strong><small>Salário, renda extra ou outro recebimento.</small></div></a>
          </div>
        </section> : <section className="couple-box">
          <div className="couple-box-label">{salaryMode ? "RENDA INDIVIDUAL" : fixedKind === "income" ? "NOVA RECEITA" : "NOVA DESPESA AVULSA"}</div><h2>{salaryMode ? "Adicionar meu salário" : fixedKind === "income" ? "Adicionar receita" : "Adicionar despesa avulsa"}</h2>
          {salaryMode && <><p>Este valor fica visível somente para você e não aparece para a outra pessoa no espaço compartilhado.</p></> }
          <form action={createTransaction} className="auth-form transaction-form">
            {fixedKind ? <input type="hidden" name="fixed_kind" value={fixedKind} /> : null}
            <label htmlFor="description">Descrição</label>
            {salaryMode && <input type="hidden" name="salary_mode" value="1" />}\n            <input id="description" name="description" placeholder="Ex.: Supermercado, salário..." defaultValue={salaryMode ? "Salário" : ""} maxLength={160} required />
            <label htmlFor="amount">Valor (R$)</label>
            <input id="amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required />
            <label htmlFor="occurred_on">Data</label>
            <input id="occurred_on" name="occurred_on" type="date" defaultValue={new Date().toISOString().slice(0,10)} required />
            <label htmlFor="status">Situação</label>
            <select id="status" name="status" defaultValue="paid"><option value="paid">Pago / Recebido</option><option value="pending">Pendente</option></select>
            {salaryMode ? <><input type="hidden" name="visibility" value="private" /><div className="salary-private-note">🔒 Registro individual · Somente você</div></> : <><label htmlFor="visibility">Privacidade</label><select id="visibility" name="visibility" defaultValue="shared"><option value="shared">Compartilhado com o casal</option><option value="private">Somente eu</option></select></>}
            <label htmlFor="notes">Observações (opcional)</label>
            <textarea id="notes" name="notes" rows={3} placeholder="Detalhes adicionais..." />
            <button className="auth-submit" type="submit">Salvar lançamento <span>→</span></button>
          </form>
        </section>}
        <section className="couple-box transactions-list-box">
          <div className="couple-box-label">HISTÓRICO RECENTE</div><h2>Movimentações</h2>
          {!rows?.length ? <p className="empty-transactions">Ainda não existem lançamentos. Cadastre o primeiro ao lado.</p> :
            <div className="real-transactions">{rows.map((item)=> <article className="real-transaction" key={item.id}>
              <div className={"real-transaction-icon "+(item.kind==="income"?"income":"expense")}>{item.kind==="income"?"↗":"↘"}</div>
              <div className="real-transaction-info"><strong>{item.description}</strong><span>{new Date(item.occurred_on+"T12:00:00").toLocaleDateString("pt-BR")} · {item.visibility==="private"?"Privado":"Compartilhado"} · {item.status==="paid"?"Concluído":"Pendente"}</span>{item.notes&&<small>{item.notes}</small>}</div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}><strong className={"real-transaction-value "+(item.kind==="income"?"income":"expense")}>{item.kind==="income"?"+":"−"} {money.format(Number(item.amount))}</strong>{item.kind === "expense" && item.status === "pending" && <form action={markTransactionPaid}><input type="hidden" name="id" value={item.id} /><button type="submit" className="transactions-back" style={{ cursor: "pointer", border: "1px solid rgba(100,220,160,.35)", color: "#7fe0ad", background: "transparent" }}>Marcar como paga</button></form>}<form action={deleteTransaction}><input type="hidden" name="id" value={item.id} /><button type="submit" className="transactions-back" style={{ cursor: "pointer", border: "1px solid rgba(255,100,100,.35)", color: "#ff8585", background: "transparent" }}>Excluir</button></form></div>
            </article>)}</div>}
        </section>
      </div>
    </section>
  </main>;
}
