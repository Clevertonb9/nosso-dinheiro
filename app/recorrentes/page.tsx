import Link from "next/link";
import MobileNav from "@/app/components/mobile-nav";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveRecurringExpense, saveRecurringIncome, updateRecurringExpenseStatus, updateRecurringIncomeStatus, deleteRecurringExpense, deleteRecurringIncome, markRecurringExpensePaid, markRecurringIncomeReceived } from "./actions";

type Props = { searchParams: Promise<{error?:string;saved?:string;deleted?:string;paid?:string;received?:string;alreadyReceived?:string;alreadyPaid?:string;tab?:string}> };
const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});

export default async function RecurringPage({searchParams}:Props) {
  const params = await searchParams;
  const tab = params.tab === "receitas" ? "receitas" : "despesas";
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const {data:membership} = await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const [{data:expenses},{data:incomes},{data:members},{data:pendingOccurrences}] = await Promise.all([
    supabase.from("recurring_expenses").select("id,description,amount,due_day,frequency,status,visibility,starts_on,ends_on,max_occurrences,category_id,owner_user_id").eq("couple_id",membership.couple_id).neq("status","cancelled").order("due_day"),
    supabase.from("recurring_incomes").select("id,description,amount,payment_day,frequency,status,starts_on,category_id").eq("couple_id",membership.couple_id).eq("owner_user_id",user.id).neq("status","cancelled").order("payment_day"),
    supabase.from("couple_memberships").select("user_id,joined_at").eq("couple_id",membership.couple_id).order("joined_at",{ascending:true}).order("user_id",{ascending:true}),
    supabase.from("financial_transactions").select("id,recurring_expense_id,recurring_income_id,occurred_on,due_date").eq("couple_id",membership.couple_id).eq("status","pending").or("recurring_expense_id.not.is.null,recurring_income_id.not.is.null"),
  ]);
  type RecentRow={id:string;kind:string;description:string;amount:number;occurred_on:string;status:string;recurring_expense_id:string|null;recurring_income_id:string|null};
  let recentRows:RecentRow[]=[];
  if(tab==="despesas"){
    const {data}=await supabase.from("financial_transactions").select("id,kind,description,amount,occurred_on,status,recurring_expense_id,recurring_income_id").eq("couple_id",membership.couple_id).eq("kind","expense").not("recurring_expense_id","is",null).order("created_at",{ascending:false}).limit(8);
    recentRows=(data??[]) as RecentRow[];
  }else{
    const {data}=await supabase.from("financial_transactions").select("id,kind,description,amount,occurred_on,status,recurring_expense_id,recurring_income_id").eq("couple_id",membership.couple_id).eq("kind","income").not("recurring_income_id","is",null).order("created_at",{ascending:false}).limit(8);
    recentRows=(data??[]) as RecentRow[];
  }
  const memberIds=(members??[]).map(m=>m.user_id);
  const {data:profiles}=memberIds.length?await supabase.from("profiles").select("id,display_name").in("id",memberIds):{data:[]};
  const memberNames=memberIds.map((id,i)=>profiles?.find(p=>p.id===id)?.display_name||`Pessoa ${i+1}`);
  const [{data:expenseCategories},{data:incomeCategories},{data:recurringShares}] = await Promise.all([
    supabase.from("categories").select("id,name,icon").eq("couple_id",membership.couple_id).eq("is_active",true).in("kind",["expense","both"]).order("name"),
    supabase.from("categories").select("id,name,icon").eq("couple_id",membership.couple_id).eq("is_active",true).in("kind",["income","both"]).order("name"),
    (expenses??[]).length?supabase.from("recurring_expense_shares").select("recurring_expense_id,member_user_id,planned_amount").in("recurring_expense_id",(expenses??[]).map(e=>e.id)):Promise.resolve({data:[]})
  ]);
  const historyRows=recentRows??[];
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(new Date());
  const freq=(f:string)=>f==="weekly"?"Semanal":f==="yearly"?"Anual":"Mensal";
  return <main className="transactions-page"><section className="transactions-wrap">
    <header className="transactions-topbar"><Link className="auth-brand" href="/">💛 nosso <b>dinheiro</b></Link><Link className="transactions-back" href="/">← Início</Link></header>
    <div className="transactions-heading"><div><div className="couple-kicker">ORGANIZAÇÃO FINANCEIRA</div><h1>Recorrentes 🔁</h1><p>Suas despesas e receitas que se repetem.</p></div></div>
    <nav className="recurring-tabs"><a className={tab==="despesas"?"active":""} href="/recorrentes">Despesas recorrentes</a><a className={tab==="receitas"?"active":""} href="/recorrentes?tab=receitas">Receitas recorrentes</a></nav>
    {params.error && <div className="auth-alert error">{params.error==="dados-invalidos"?"Confira os campos informados.":params.error==="divisao-invalida"?"A divisão compartilhada precisa somar exatamente o valor total.":params.error==="categoria-invalida"?"Escolha uma categoria ativa e válida para o tipo de recorrência.":"Não foi possível salvar. Tente novamente."}</div>}
    {params.saved && <div className="auth-alert success">Recorrência atualizada.</div>}{params.paid && <div className="auth-alert success">Pagamento registrado. Confira a próxima ocorrência na lista; se a recorrência estiver pausada, ela não será gerada.</div>}{params.received && <div className="auth-alert success">Receita recebida. Confira a próxima entrada na lista; se a recorrência estiver pausada, ela não será gerada.</div>}{(params.alreadyReceived||params.alreadyPaid)&&<div className="auth-alert success">Esta ocorrência já foi processada.</div>}{params.deleted && <div className="auth-alert success">Recorrência cancelada. O histórico foi preservado.</div>}
    {tab==="despesas" ? <div className="transactions-layout">
      <section className="couple-box"><div className="couple-box-label">NOVA DESPESA</div><h2>Adicionar recorrência</h2>
        <form action={saveRecurringExpense} className="auth-form transaction-form">
          <label>Descrição</label><input name="description" placeholder="Ex.: Aluguel, internet, academia" maxLength={160} required/>
          <label>Valor (R$)</label><input name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required/>
          <label>Categoria</label><select name="category_id" required defaultValue=""><option value="" disabled>Escolha uma categoria</option>{(expenseCategories??[]).map(cat=><option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>)}</select><a className="card-link" href="/categorias">+ Criar ou gerenciar categorias</a>
          <label>Dia do vencimento</label><input name="due_day" type="number" min="1" max="31" defaultValue="10" required/>
          <label>Frequência</label><select name="frequency" defaultValue="monthly"><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select>
          <label>Começa em</label><input name="starts_on" type="date" defaultValue={today} required/><p className="auth-note">Semanal: repete a cada 7 dias a partir da data inicial. Mensal e anual: usa o dia informado.</p>
          <label>Até quando (data final opcional)</label><input name="ends_on" type="date"/>
          <label>Limite de repetições (opcional)</label><input name="max_occurrences" type="number" min="1" placeholder="Sem limite"/>
          <label>Tipo</label><select name="visibility" defaultValue="shared"><option value="shared">Compartilhada 💛</option><option value="private">Pessoal 🔒</option></select>
          <p className="auth-note">Para despesas compartilhadas, informe quanto cada pessoa ficará responsável. A soma deve ser igual ao total.</p>
          <div className="launch-split-grid"><label>{memberNames[0]??"Pessoa 1"} (R$)<input name="share_one" type="number" min="0" step="0.01" placeholder="0,00"/></label><label>{memberNames[1]??"Pessoa 2"} (R$)<input name="share_two" type="number" min="0" step="0.01" placeholder="0,00"/></label></div>
          <input type="hidden" name="status" value="active"/>
          <button className="auth-submit" type="submit">Salvar recorrência 💛</button>
        </form>
      </section>
      <section className="couple-box transactions-list-box"><div className="couple-box-label">CONTAS PROGRAMADAS</div><h2>Despesas recorrentes</h2>
        {!expenses?.length?<p className="empty-transactions">Nenhuma despesa recorrente cadastrada.</p>:(expenses??[]).map(item=><article className="real-transaction" key={item.id}>
          <div className="real-transaction-icon expense">🔁</div><div className="real-transaction-info"><strong>{item.description}</strong><span>{freq(item.frequency)} · Vence dia {item.due_day} · {item.visibility==="shared"?"Compartilhada":"Pessoal"}{(expenseCategories??[]).find(cat=>cat.id===item.category_id)?` · ${(expenseCategories??[]).find(cat=>cat.id===item.category_id)?.icon} ${(expenseCategories??[]).find(cat=>cat.id===item.category_id)?.name}`:""}</span><small>{item.status==="active"?"Ativa":"Pausada"}{item.ends_on?" · Até "+new Date(item.ends_on+"T12:00:00").toLocaleDateString("pt-BR"):" · Sem fim"}</small>{item.visibility==="shared"&&<small>Divisão: {(recurringShares??[]).filter(s=>s.recurring_expense_id===item.id).map(s=>`${memberNames[memberIds.indexOf(s.member_user_id)]??"Pessoa"} ${money.format(Number(s.planned_amount))}`).join(" · ")}</small>}<small>Próximo vencimento: {(()=>{const next=(pendingOccurrences??[]).find(x=>x.recurring_expense_id===item.id);return next?new Date((next.due_date??next.occurred_on)+"T12:00:00").toLocaleDateString("pt-BR"):"Aguardando próxima ocorrência"})()}</small></div>
          <div className="recurring-item-actions"><strong>{money.format(Number(item.amount))}</strong>{["active","paused"].includes(item.status)&&(pendingOccurrences??[]).some(x=>x.recurring_expense_id===item.id)&&<form action={markRecurringExpensePaid}><input type="hidden" name="id" value={item.id}/><button className="launch-action-button mark-paid">Marcar como paga</button></form>}{item.owner_user_id===user.id&&<><form action={updateRecurringExpenseStatus}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="status" value={item.status==="active"?"paused":"active"}/><button className="launch-action-button">{item.status==="active"?"Pausar":"Ativar"}</button></form><form action={deleteRecurringExpense}><input type="hidden" name="id" value={item.id}/><button className="launch-action-button delete-launch">Excluir</button></form></>}</div>
        </article>)}
      </section>
    </div> : <div className="transactions-layout">
      <section className="couple-box"><div className="couple-box-label">RENDA INDIVIDUAL</div><h2>Nova receita recorrente</h2>
        <form action={saveRecurringIncome} className="auth-form transaction-form">
          <label>Descrição</label><input name="description" placeholder="Ex.: Salário" maxLength={160} required/>
          <label>Valor (R$)</label><input name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required/>
          <label>Categoria</label><select name="category_id" required defaultValue={incomeCategories?.find(cat=>cat.name.toLocaleLowerCase("pt-BR")==="salário"||cat.name.toLocaleLowerCase("pt-BR")==="salario")?.id??""}><option value="" disabled>Escolha uma categoria</option>{(incomeCategories??[]).map(cat=><option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>)}</select><a className="card-link" href="/categorias">+ Criar ou gerenciar categorias</a>
          <label>Dia do pagamento</label><input name="payment_day" type="number" min="1" max="31" defaultValue="5" required/>
          <label>Frequência</label><select name="frequency" defaultValue="monthly"><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select>
          <label>Começa em</label><input name="starts_on" type="date" defaultValue={today} required/>
          <label>Até quando (opcional)</label><input name="ends_on" type="date"/>
          <label>Limite de recebimentos (opcional)</label><input name="max_occurrences" type="number" min="1" placeholder="Sem limite"/>
          <button className="auth-submit" type="submit">Salvar receita recorrente 💛</button>
        </form>
      </section>
      <section className="couple-box transactions-list-box"><div className="couple-box-label">SOMENTE VOCÊ VÊ</div><h2>Receitas recorrentes</h2>
        {!incomes?.length?<p className="empty-transactions">Nenhuma receita recorrente cadastrada.</p>:(incomes??[]).map(item=><article className="real-transaction" key={item.id}>
          <div className="real-transaction-icon income">💰</div><div className="real-transaction-info"><strong>{item.description}</strong><span>{freq(item.frequency)} · Dia {item.payment_day}{(incomeCategories??[]).find(cat=>cat.id===item.category_id)?` · ${(incomeCategories??[]).find(cat=>cat.id===item.category_id)?.icon} ${(incomeCategories??[]).find(cat=>cat.id===item.category_id)?.name}`:""}</span><small>{item.status==="active"?"Ativa":"Pausada"}</small><small>Próximo recebimento: {(()=>{const next=(pendingOccurrences??[]).find(x=>x.recurring_income_id===item.id);return next?new Date(next.occurred_on+"T12:00:00").toLocaleDateString("pt-BR"):"Aguardando próxima ocorrência"})()}</small></div>
          <div className="recurring-item-actions"><strong>{money.format(Number(item.amount))}</strong>{["active","paused"].includes(item.status)&&(pendingOccurrences??[]).some(x=>x.recurring_income_id===item.id)&&<form action={markRecurringIncomeReceived}><input type="hidden" name="id" value={item.id}/><button className="launch-action-button mark-paid">Marcar recebida</button></form>}<form action={updateRecurringIncomeStatus}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="status" value={item.status==="active"?"paused":"active"}/><button className="launch-action-button">{item.status==="active"?"Pausar":"Ativar"}</button></form><form action={deleteRecurringIncome}><input type="hidden" name="id" value={item.id}/><button className="launch-action-button delete-launch">Excluir</button></form></div>
        </article>)}
      </section>
    </div>}
    <section className="couple-box recurring-history"><div className="couple-box-label">HISTÓRICO RECENTE</div><h2>{tab==="despesas"?"Movimentações recorrentes":"Receitas recorrentes recebidas"}</h2>
      {!historyRows.length?<p className="empty-transactions">Nenhuma movimentação recorrente registrada ainda.</p>:historyRows.map(item=><article className="real-transaction" key={item.id}><div className={"real-transaction-icon "+(item.kind==="income"?"income":"expense")}>{item.kind==="income"?"↗":"↘"}</div><div className="real-transaction-info"><strong>{item.description}</strong><span>{new Date(item.occurred_on+"T12:00:00").toLocaleDateString("pt-BR")} · {item.status==="paid"?(item.kind==="income"?"Recebido":"Pago"):"Pendente"}</span></div><strong>{money.format(Number(item.amount))}</strong></article>)}
    </section>
  </section><MobileNav active="recurring"/>
  </main>;
}
