import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";

type Props={searchParams:Promise<{period?:string;kind?:string}>};
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
export default async function ChartsPage({searchParams}:Props){
 const params=await searchParams;
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/login");
 const {data:membership}=await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
 if(!membership) redirect("/casal");
 const now=new Date();
 const period=params.period??"month";
 const start=period==="year"?new Date(now.getFullYear(),0,1):period==="3months"?new Date(now.getFullYear(),now.getMonth()-2,1):period==="6months"?new Date(now.getFullYear(),now.getMonth()-5,1):new Date(now.getFullYear(),now.getMonth(),1);
 let query=supabase.from("financial_transactions").select("id,kind,amount,status,visibility,owner_user_id,occurred_on,category_id").eq("couple_id",membership.couple_id).gte("occurred_on",start.toISOString().slice(0,10)).lte("occurred_on",now.toISOString().slice(0,10));
 if(params.kind==="personal") query=query.eq("visibility","private").eq("owner_user_id",user.id);
 if(params.kind==="shared") query=query.eq("visibility","shared");
 const {data:rows}=await query;
 const data=rows??[];
 const ids=[...new Set(data.map(x=>x.category_id).filter(Boolean))] as string[];
 const {data:categories}=ids.length?await supabase.from("categories").select("id,name,icon,color").in("id",ids):{data:[]};
 const expenseRows=data.filter(x=>x.kind==="expense"&&x.status==="paid");
 const incomeRows=data.filter(x=>x.kind==="income"&&x.status==="paid");
 const totalExpenses=expenseRows.reduce((s,x)=>s+Number(x.amount),0);
 const totalIncome=incomeRows.reduce((s,x)=>s+Number(x.amount),0);
 const groups=(categories??[]).map(c=>({...c,total:expenseRows.filter(x=>x.category_id===c.id).reduce((s,x)=>s+Number(x.amount),0)})).filter(c=>c.total>0).sort((a,b)=>b.total-a.total);
 const months=Array.from({length:6},(_,i)=>{const d=new Date(now.getFullYear(),now.getMonth()-5+i,1);const key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");return {label:d.toLocaleDateString("pt-BR",{month:"short"}),income:incomeRows.filter(x=>String(x.occurred_on).startsWith(key)).reduce((s,x)=>s+Number(x.amount),0),expense:expenseRows.filter(x=>String(x.occurred_on).startsWith(key)).reduce((s,x)=>s+Number(x.amount),0)}});
 const max=Math.max(1,...months.flatMap(m=>[m.income,m.expense]));
 return <main className="transactions-page"><section className="transactions-wrap">
  <header className="transactions-topbar"><a className="auth-brand" href="/">💛 nosso <b>dinheiro</b></a><a className="transactions-back" href="/">← Início</a></header>
  <div className="transactions-heading"><div><div className="couple-kicker">VISÃO FINANCEIRA</div><h1>Gráficos 📊</h1><p>Indicadores calculados somente com os dados que você tem permissão para ver.</p></div></div>
  <form className="settlement-filters" method="get"><label>Período<select name="period" defaultValue={period}><option value="month">Este mês</option><option value="3months">Últimos 3 meses</option><option value="6months">Últimos 6 meses</option><option value="year">Este ano</option></select></label><label>Tipo<select name="kind" defaultValue={params.kind??"all"}><option value="all">Tudo que posso ver</option><option value="personal">Pessoal</option><option value="shared">Compartilhado</option></select></label><button className="auth-submit">Filtrar</button></form>
  <div className="grid stats"><article className="card"><div className="stat-head">Despesas pagas</div><div className="stat-value">{money.format(totalExpenses)}</div></article><article className="card"><div className="stat-head">Minhas receitas recebidas</div><div className="stat-value">{money.format(totalIncome)}</div></article></div>
  <section className="launch-history-card"><h2>Despesas por categoria</h2>{!groups.length?<p className="empty-transactions">Ainda não há despesas pagas neste período.</p>:groups.map(c=><div className="chart-category-row" key={c.id}><span>{c.icon} {c.name}</span><div><i style={{width:(c.total/totalExpenses*100)+"%",background:c.color}}/></div><strong>{money.format(c.total)}</strong></div>)}</section>
  <section className="launch-history-card"><h2>Evolução mensal · últimos 6 meses</h2>{months.map(m=><div className="chart-month-row" key={m.label}><b>{m.label}</b><div><i style={{width:(m.income/max*100)+"%"}}/></div><div><i style={{width:(m.expense/max*100)+"%"}}/></div><small>{money.format(m.income)} / {money.format(m.expense)}</small></div>)}<p className="auth-note">Barras: receitas recebidas / despesas pagas. As receitas exibidas são somente as suas.</p></section>
 </section></main>;
}
