import Link from "next/link";
import MobileNav from "@/app/components/mobile-nav";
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
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(now);
 const [localYear,localMonth]=today.split("-").map(Number);
 const period=params.period??"month";
 const start=period==="year"?`${localYear}-01-01`:period==="3months"?new Date(Date.UTC(localYear,localMonth-1-2,1)).toISOString().slice(0,10):period==="6months"?new Date(Date.UTC(localYear,localMonth-1-5,1)).toISOString().slice(0,10):`${localYear}-${String(localMonth).padStart(2,"0")}-01`;
 let query=supabase.from("financial_transactions").select("id,kind,amount,status,visibility,owner_user_id,occurred_on,category_id").eq("couple_id",membership.couple_id).gte("occurred_on",start).lte("occurred_on",today);
 if(params.kind==="personal") query=query.eq("visibility","private").eq("owner_user_id",user.id);
 if(params.kind==="shared") query=query.eq("visibility","shared");
 const {data:rows}=await query;
 const data=rows??[];
 const sharedIds=data.filter(x=>x.kind==="expense"&&x.status==="paid"&&x.visibility==="shared").map(x=>x.id);
 const [{data:members},{data:parts}] = await Promise.all([
  supabase.from("couple_memberships").select("user_id,joined_at").eq("couple_id",membership.couple_id).order("joined_at",{ascending:true}),
  sharedIds.length?supabase.from("expense_shares").select("transaction_id,member_user_id,planned_amount").in("transaction_id",sharedIds):Promise.resolve({data:[]})
 ]);
 const memberIds=(members??[]).map(m=>m.user_id);
 const {data:profiles}=memberIds.length?await supabase.from("profiles").select("id,display_name").in("id",memberIds):{data:[]};
 const ids=[...new Set(data.map(x=>x.category_id).filter(Boolean))] as string[];
 const {data:categories}=ids.length?await supabase.from("categories").select("id,name,icon,color").in("id",ids):{data:[]};
 const expenseRows=data.filter(x=>x.kind==="expense"&&x.status==="paid");
 const incomeRows=data.filter(x=>x.kind==="income"&&x.status==="paid");
 const totalExpenses=expenseRows.reduce((s,x)=>s+Number(x.amount),0);
 const totalIncome=incomeRows.reduce((s,x)=>s+Number(x.amount),0);
 const groups=(categories??[]).map(c=>({...c,total:expenseRows.filter(x=>x.category_id===c.id).reduce((s,x)=>s+Number(x.amount),0)})).filter(c=>c.total>0).sort((a,b)=>b.total-a.total);
 const months=Array.from({length:6},(_,i)=>{const d=new Date(Date.UTC(localYear,localMonth-1-5+i,1));const key=d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0");return {label:d.toLocaleDateString("pt-BR",{month:"short",timeZone:"UTC"}),income:incomeRows.filter(x=>String(x.occurred_on).startsWith(key)).reduce((s,x)=>s+Number(x.amount),0),expense:expenseRows.filter(x=>String(x.occurred_on).startsWith(key)).reduce((s,x)=>s+Number(x.amount),0)}});
 const max=Math.max(1,...months.flatMap(m=>[m.income,m.expense]));
 const donutParts=groups.reduce((acc,c)=>{const start=acc.total;const end=start+(totalExpenses?c.total/totalExpenses*100:0);acc.segments.push(`${c.color} ${start}% ${end}%`);acc.total=end;return acc;},{segments:[] as string[],total:0});
 const donutBackground=groups.length?`conic-gradient(${donutParts.segments.join(",")})`:"conic-gradient(#eee8d4 0% 100%)";
 const sharedTotal=(parts??[]).reduce((sum,p)=>sum+Number(p.planned_amount),0);
 const memberComparison=(members??[]).map((m,i)=>({id:m.user_id,name:profiles?.find(p=>p.id===m.user_id)?.display_name||`Pessoa ${i+1}`,total:(parts??[]).filter(p=>p.member_user_id===m.user_id).reduce((sum,p)=>sum+Number(p.planned_amount),0)}));
 const linePoints=months.map((m,i)=>{const x=12+i*(476/Math.max(1,months.length-1));const y=132-(m.expense/max)*112;return `${x},${y}`;}).join(" ");
 return <main className="transactions-page"><section className="transactions-wrap">
  <header className="transactions-topbar"><Link className="auth-brand" href="/">💛 nosso <b>dinheiro</b></Link><Link className="transactions-back" href="/">← Início</Link></header>
  <div className="transactions-heading"><div><div className="couple-kicker">VISÃO FINANCEIRA</div><h1>Gráficos 📊</h1><p>Indicadores calculados somente com os dados que você tem permissão para ver.</p></div></div>
  <form className="settlement-filters" method="get"><label>Período<select name="period" defaultValue={period}><option value="month">Este mês</option><option value="3months">Últimos 3 meses</option><option value="6months">Últimos 6 meses</option><option value="year">Este ano</option></select></label><label>Tipo<select name="kind" defaultValue={params.kind??"all"}><option value="all">Tudo que posso ver</option><option value="personal">Pessoal</option><option value="shared">Compartilhado</option></select></label><button className="auth-submit">Filtrar</button></form>
  <div className="grid stats"><article className="card"><div className="stat-head">Despesas pagas</div><div className="stat-value">{money.format(totalExpenses)}</div></article><article className="card"><div className="stat-head">Minhas receitas recebidas</div><div className="stat-value">{money.format(totalIncome)}</div></article></div>
  <section className="launch-history-card"><h2>Despesas por categoria</h2><div className="chart-donut-layout"><div className="chart-donut" style={{background:donutBackground}}><div><strong>{money.format(totalExpenses)}</strong><small>Total gasto</small></div></div><div className="chart-donut-legend">{groups.map(c=><div key={c.id}><span style={{background:c.color}}/><span>{c.icon} {c.name}</span><b>{totalExpenses?(c.total/totalExpenses*100).toFixed(1):"0"}%</b></div>)}</div></div>{!groups.length?<p className="empty-transactions">Ainda não há despesas pagas neste período.</p>:groups.map(c=><div className="chart-category-row" key={c.id}><span>{c.icon} {c.name}</span><div><i style={{width:(c.total/totalExpenses*100)+"%",background:c.color}}/></div><strong>{money.format(c.total)}</strong></div>)}</section>
  <section className="launch-history-card"><h2>Evolução mensal · últimos 6 meses</h2><div className="chart-line-wrap"><svg viewBox="0 0 500 150" role="img" aria-label="Linha de evolução das despesas pagas nos últimos seis meses"><polyline points={linePoints} fill="none" stroke="#6CB4EE" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>{months.map((m,i)=>{const x=12+i*(476/Math.max(1,months.length-1));const y=132-(m.expense/max)*112;return <circle key={m.label} cx={x} cy={y} r="5" fill="#6CB4EE"/>;})}</svg><div className="chart-line-labels">{months.map(m=><span key={m.label}>{m.label}</span>)}</div></div>{months.map(m=><div className="chart-month-row" key={m.label}><b>{m.label}</b><div><i style={{width:(m.income/max*100)+"%"}}/></div><div><i style={{width:(m.expense/max*100)+"%"}}/></div><small>{money.format(m.income)} / {money.format(m.expense)}</small></div>)}<p className="auth-note">Barras: receitas recebidas / despesas pagas. A linha mostra a evolução das despesas. As receitas exibidas são somente as suas.</p></section>
  <section className="launch-history-card"><h2>Divisão dos gastos compartilhados</h2><p className="auth-note">Comparação baseada somente nas partes planejadas das despesas compartilhadas pagas.</p>{!sharedTotal?<p className="empty-transactions">Ainda não há despesas compartilhadas pagas neste período.</p>:memberComparison.map(m=><div className="chart-category-row" key={m.id}><span>{m.name}</span><div><i style={{width:(m.total/sharedTotal*100)+"%",background:"#6CB4EE"}}/></div><strong>{money.format(m.total)}</strong></div>)}</section>
 </section><MobileNav active="charts"/>
  </main>;
}
