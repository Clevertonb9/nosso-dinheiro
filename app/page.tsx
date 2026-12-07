import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const dateBR = (value:string) => new Date(value+"T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short"});
export default async function Home() {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:membership}=await supabase.from("couple_memberships").select("couple_id,share_percentage").eq("user_id",user.id).maybeSingle();
  if(!membership) redirect("/casal");

  const now=new Date();
  const monthStart=new Date(now.getFullYear(),now.getMonth(),1).toISOString().slice(0,10);
  const nextWeek=new Date(now.getFullYear(),now.getMonth(),now.getDate()+7).toISOString().slice(0,10);
  const [{data:monthRows},{data:recentRows},{count:members}] = await Promise.all([
    supabase.from("financial_transactions").select("kind,amount,status,visibility").eq("couple_id",membership.couple_id).gte("occurred_on",monthStart).lte("occurred_on",now.toISOString().slice(0,10)),
    supabase.from("financial_transactions").select("id,kind,description,amount,occurred_on,status,visibility").eq("couple_id",membership.couple_id).order("occurred_on",{ascending:false}).limit(6),
    supabase.from("couple_memberships").select("*",{count:"exact",head:true}).eq("couple_id",membership.couple_id)
  ]);

  const visibleMonth=monthRows??[];
  const incomes=visibleMonth.filter(x=>x.kind==="income"&&x.status==="paid").reduce((s,x)=>s+Number(x.amount),0);
  const expenses=visibleMonth.filter(x=>x.kind==="expense"&&x.status==="paid").reduce((s,x)=>s+Number(x.amount),0);
  const pendingExpenses=visibleMonth.filter(x=>x.kind==="expense"&&x.status==="pending").reduce((s,x)=>s+Number(x.amount),0);
  const balance=incomes-expenses;
  const firstName=user.user_metadata?.display_name?.split(" ")[0] || user.email?.split("@")[0] || "Olá";
  const todayLabel=now.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"});
  const upcoming=(recentRows??[]).filter(x=>x.kind==="expense"&&x.status==="pending").slice(0,3);

  const cards=[
    {label:"Resultado do mês",value:money.format(balance),note:"Receitas menos despesas pagas",icon:"◈",className:""},
    {label:"Receitas recebidas",value:money.format(incomes),note:"Neste mês",icon:"↗",className:"positive"},
    {label:"Despesas pagas",value:money.format(expenses),note:"Neste mês",icon:"↘",className:""},
    {label:"Despesas pendentes",value:money.format(pendingExpenses),note:"Aguardando pagamento",icon:"▣",className:""}
  ];
  return <main className="dashboard">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">N</div><div className="brand-name">nosso <span>dinheiro</span></div></div>
      <div className="nav-label">MENU PRINCIPAL</div>
      <nav className="nav">
        <a className="nav-item active" href="/"><span className="nav-icon">⌂</span>Visão geral</a>
        <a className="nav-item" href="/lancamentos"><span className="nav-icon">⇄</span>Lançamentos</a>
        <a className="nav-item" href="/recorrentes"><span className="nav-icon">↻</span>Despesas recorrentes</a>
        <a className="nav-item" href="/casal"><span className="nav-icon">◎</span>Espaço do casal</a>
      </nav>
      <div className="sidebar-bottom"><div className="nav-label">PREFERÊNCIAS</div><nav className="nav"><a className="nav-item" href="/casal"><span className="nav-icon">⚙</span>Configurações</a></nav></div>
    </aside>
    <section className="main">
      <header className="topbar"><div><div className="eyebrow">{todayLabel}</div><h1>Visão geral</h1></div><div className="top-actions"><div className="avatar-pair"><div className="avatar one">{firstName.slice(0,1).toUpperCase()}</div><div className="avatar two">{members===2?"♥":"+"}</div></div></div></header>
      <div className="welcome"><h1>Olá, {firstName}! 👋</h1><p>Acompanhe a saúde financeira do espaço de vocês.</p></div>
      <div className="grid stats">{cards.map(card=><article className="card" key={card.label}><div className="stat-head"><span>{card.label}</span><span className="stat-icon">{card.icon}</span></div><div className="stat-value">{card.value}</div><div className="stat-foot">{card.note}</div></article>)}</div>
      <div className="grid content-grid">
        <div className="grid">
          <article className="card balance-card"><div className="balance-label">Resultado financeiro do mês</div><div className="balance-value">{money.format(balance)}</div><div className="balance-foot"><span>{balance>=0?"↗":"↘"}</span><span>Considera apenas receitas e despesas pagas</span></div></article>
          <article className="card"><div className="card-title-row"><div className="card-title">Últimos lançamentos</div><a className="card-link" href="/lancamentos">Ver todos →</a></div>
            {!recentRows?.length?<p className="dashboard-empty">Nenhum lançamento cadastrado. Comece adicionando uma receita ou despesa.</p>:
              <div className="transactions">{recentRows.map(item=><div className="transaction" key={item.id}><div className="transaction-icon">{item.kind==="income"?"↗":"↘"}</div><div className="transaction-info"><div className="transaction-name">{item.description}</div><div className="transaction-meta">{dateBR(item.occurred_on)} · {item.visibility==="private"?"Pessoal":"Compartilhada"} · {item.status==="paid"?"Concluído":"Pendente"}</div></div><div className={"transaction-amount "+(item.kind==="income"?"positive":"negative")}>{item.kind==="income"?"+":"−"} {money.format(Number(item.amount))}</div></div>)}</div>}
          </article>
        </div>
        <div className="grid">
          <article className="card"><div className="card-title-row"><div className="card-title">Ações rápidas</div></div><div className="quick-actions"><a className="quick-action" href="/lancamentos?tipo=salario"><span>▣</span>Meu salário (privado)</a><a className="quick-action" href="/lancamentos?tipo=receita"><span>＋</span>Nova receita</a><a className="quick-action" href="/lancamentos?tipo=despesa"><span>－</span>Nova despesa</a><a className="quick-action" href="/casal"><span>♡</span>Espaço do casal</a></div></article>
          <article className="card"><div className="card-title-row"><div className="card-title">Participação no espaço</div><a className="card-link" href="/casal">Detalhes</a></div><div className="member-status"><strong>{members??0} de 2 participantes</strong><p>{members===2?"Os dois usuários estão conectados.":"Convide a outra pessoa para compartilhar as finanças."}</p></div>{members!==2&&<a className="auth-submit member-invite" href="/casal">Convidar parceiro <span>→</span></a>}</article>
          <article className="card"><div className="card-title-row"><div className="card-title">Despesas pendentes</div><a className="card-link" href="/lancamentos">Ver histórico</a></div>{!upcoming.length?<p className="dashboard-empty">Nenhuma despesa pendente nos lançamentos recentes.</p>:upcoming.map(item=><div className="transaction" key={item.id}><div className="transaction-icon">◷</div><div className="transaction-info"><div className="transaction-name">{item.description}</div><div className="transaction-meta">{dateBR(item.occurred_on)}</div></div><div className="transaction-amount negative">{money.format(Number(item.amount))}</div></div>)}</article>
        </div>
      </div>
    </section>
    <nav className="mobile-nav"><a href="/"><span>⌂</span>Início</a><a href="/lancamentos"><span>⇄</span>Lançamentos</a><a href="/casal"><span>♡</span>Casal</a></nav>
  </main>;
}
