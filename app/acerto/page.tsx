import Link from "next/link";
import MobileNav from "@/app/components/mobile-nav";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { registerSettlementPayment, undoSettlementPayment } from "./actions";

type Props = { searchParams: Promise<{ error?: string; saved?: string; undone?: string; month?: string; status?: string; q?: string }> };
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default async function SettlementsPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id")
    .eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");

  const month = /^\d{4}-\d{2}$/.test(params.month ?? "") ? params.month! : new Date().toISOString().slice(0, 7);
  const start = month + "-01";
  const endDate = new Date(Number(month.slice(0,4)), Number(month.slice(5,7)), 0);
  const end = endDate.toISOString().slice(0,10);
  const { data: transactions } = await supabase.from("financial_transactions")
    .select("id,description,amount,occurred_on,category_id")
    .eq("couple_id", membership.couple_id).eq("kind", "expense").eq("visibility", "shared")
    .gte("occurred_on", start).lte("occurred_on", end).order("occurred_on", { ascending: false });
  const ids = (transactions ?? []).map((t) => t.id);
  const [{ data: shares }, { data: payments }, { data: members }, { data: categories }] = await Promise.all([
    ids.length ? supabase.from("expense_shares").select("id,transaction_id,member_user_id,planned_amount").in("transaction_id", ids) : Promise.resolve({data: []}),
    ids.length ? supabase.from("expense_payments").select("id,transaction_id,payer_user_id,payee_user_id,amount,paid_at,confirmed_by").in("transaction_id", ids) : Promise.resolve({data: []}),
    supabase.from("couple_memberships").select("user_id,joined_at").eq("couple_id", membership.couple_id).order("joined_at", {ascending:true}),
    supabase.from("categories").select("id,name,icon").eq("couple_id", membership.couple_id),
  ]);
  const memberIds = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = memberIds.length ? await supabase.from("profiles").select("id,display_name").in("id", memberIds) : {data: []};
  const name = (id: string) => profiles?.find((p) => p.id === id)?.display_name || "Pessoa";
  const records = (transactions ?? []).map((t) => {
    const parts = (shares ?? []).filter((s) => s.transaction_id === t.id);
    const paid = (payments ?? []).filter((p) => p.transaction_id === t.id);
    const due = parts.reduce((sum, s) => sum + Number(s.planned_amount), 0);
    const confirmed = paid.reduce((sum, p) => sum + Number(p.amount), 0);
    const status = confirmed <= 0 ? "pending" : confirmed + 0.005 >= due ? "settled" : "partial";
    return {...t, parts, paid, due, confirmed, status};
  }).filter((t) => !params.status || params.status === "all" || t.status === params.status)
    .filter((t) => !params.q || t.description.toLowerCase().includes(params.q.toLowerCase()));
  const errors: Record<string,string> = {
    "dados-invalidos":"Confira os dados do pagamento.", "conta-nao-encontrada":"Despesa compartilhada não encontrada.",
    "divisao-invalida":"A divisão dessa despesa ainda não foi registrada.", "valor-excede":"O valor informado ultrapassa a parte pendente.",
    "nao-salvou":"Não foi possível registrar a confirmação.", 
  };

  return <main className="transactions-page"><section className="transactions-wrap">
    <header className="transactions-topbar"><Link className="auth-brand" href="/">💛 nosso <b>dinheiro</b></Link><Link className="transactions-back" href="/">← Início</Link></header>
    <div className="transactions-heading"><div><div className="couple-kicker">ORGANIZAÇÃO DO CASAL</div><h1>Acerto de contas 💛</h1><p>Só despesas compartilhadas. Despesas pessoais, receitas e salário nunca entram.</p></div></div>
    {params.error && <div className="auth-alert error">{errors[params.error] ?? "Ocorreu um erro."}</div>}
    {params.saved && <div className="auth-alert success">Pagamento confirmado e registrado.</div>}
    {params.undone && <div className="auth-alert success">Confirmação desfeita.</div>}
    <section className="launch-history-card">
      <form className="settlement-filters" method="get"><label>Mês <input type="month" name="month" defaultValue={month}/></label><label>Status <select name="status" defaultValue={params.status ?? "all"}><option value="all">Todas</option><option value="pending">Pendentes</option><option value="partial">Parciais</option><option value="settled">Acertadas</option></select></label><label>Buscar <input name="q" placeholder="Descrição..." defaultValue={params.q}/></label><button className="auth-submit" type="submit">Filtrar</button></form>
      <div className="launch-history-list">{records.map((t) => {
        const parts = memberIds.map((id) => ({id, share: t.parts.find((s) => s.member_user_id === id)})).filter((x) => x.share);
        return <article className="settlement-card" key={t.id}>
          <div className="row"><strong>{t.description}</strong><span className="badge">{t.status === "pending" ? "Pendente" : t.status === "partial" ? "Parcial" : "Acertada"}</span></div>
          <small>{new Date(t.occurred_on + "T12:00:00").toLocaleDateString("pt-BR")} · {categories?.find((c) => c.id === t.category_id)?.icon ?? "💛"} {categories?.find((c) => c.id === t.category_id)?.name ?? "Sem categoria"} · Total {money.format(Number(t.amount))}</small>
          <div className="settlement-parts">{parts.map(({id,share}) => {
            const paid = t.paid.filter((p) => p.payer_user_id === id).reduce((sum,p) => sum + Number(p.amount),0);
            return <div key={id}><b>{name(id)}</b><span>Responsável: {money.format(Number(share!.planned_amount))}</span><span>Pago confirmado: {money.format(paid)}</span><span>Falta pagar: {money.format(Math.max(0,Number(share!.planned_amount)-paid))}</span></div>;
          })}</div>
          {t.paid.length > 0 && <div className="settlement-payments">{t.paid.map((p) => <div key={p.id}><span>{name(p.payer_user_id)} → {name(p.payee_user_id)} · {money.format(Number(p.amount))}</span>{p.confirmed_by===user.id && <form action={undoSettlementPayment}><input type="hidden" name="payment_id" value={p.id}/><button className="launch-action-button delete-launch">Desfazer</button></form>}</div>)}</div>}
          {t.status !== "settled" && <form action={registerSettlementPayment} className="settlement-payment-form">
            <input type="hidden" name="transaction_id" value={t.id}/>
            <input type="hidden" name="payer_user_id" value={user.id}/>
            <label>Você pagou para <select name="payee_user_id" required>{parts.filter(({id})=>id!==user.id).map(({id})=><option key={id} value={id}>{name(id)}</option>)}</select></label>
            <label>Valor confirmado (R$) <input name="amount" type="number" min="0.01" step="0.01" required/></label>
            <button className="auth-submit" type="submit">Confirmar pagamento</button>
          </form>}
        </article>;
      })}</div>
      {!records.length && <p className="empty-transactions">Nenhuma despesa compartilhada encontrada neste filtro. 💛</p>}
    </section>
  </section><MobileNav active="settlement"/>
  </main>;
}
