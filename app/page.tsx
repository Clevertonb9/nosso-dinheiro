import Link from "next/link";
import MobileNav from "@/app/components/mobile-nav";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const dateBR = (value:string) => new Date(value+"T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short"});
export default async function Home() {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) return <main className="welcome-page">
    <section className="welcome-card">
      <div className="welcome-brand">💛 nosso <strong>dinheiro</strong></div>
      <div className="welcome-illustration"><span className="welcome-couple">🧑‍🤝‍🧑</span><span className="welcome-heart">💛</span><span className="welcome-pig">🐷</span></div>
      <span className="welcome-kicker">FINANÇAS A DOIS, COM LEVEZA</span>
      <h1>Nosso Dinheiro 💛</h1>
      <p>Um cantinho fofo e organizado para cuidar do dinheiro de vocês, sem abrir mão da privacidade de cada um.</p>
      <div className="welcome-actions"><a className="welcome-primary" href="/login">Entrar na minha conta <span>→</span></a><a className="welcome-secondary" href="/login#signup">Criar novo casal 💛</a></div>
      <div className="welcome-privacy">🔒 Cada pessoa tem seu próprio acesso. Receitas e gastos pessoais permanecem privados.</div>
    </section>
  </main>;
  const {data:membership}=await supabase.from("couple_memberships").select("couple_id,share_percentage").eq("user_id",user.id).maybeSingle();
  if(!membership) redirect("/casal");

  const now=new Date();
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(now);
  const [localYear,localMonth,localDay]=today.split("-").map(Number);
  const monthStart=`${localYear}-${String(localMonth).padStart(2,"0")}-01`;
  const monthEnd=new Date(Date.UTC(localYear,localMonth,0)).toISOString().slice(0,10);
  const chartStart=new Date(Date.UTC(localYear,localMonth-1-5,1)).toISOString().slice(0,10);
  const nextWeek=new Date(Date.UTC(localYear,localMonth-1,localDay+7)).toISOString().slice(0,10);
  const [{data:monthRows},{data:recentRows},{data:upcomingRows},{count:members}] = await Promise.all([
    supabase.from("financial_transactions").select("id,kind,amount,status,visibility,description,owner_user_id,occurred_on").eq("couple_id",membership.couple_id).gte("occurred_on",chartStart).lte("occurred_on",today),
    supabase.from("financial_transactions").select("id,kind,description,amount,occurred_on,status,visibility,recurring_expense_id").eq("couple_id",membership.couple_id).order("created_at",{ascending:false}).limit(6),
    supabase.from("financial_transactions").select("id,kind,description,amount,occurred_on,status,visibility,recurring_expense_id").eq("couple_id",membership.couple_id).eq("kind","expense").eq("status","pending").gte("occurred_on",today).lte("occurred_on",nextWeek).order("occurred_on",{ascending:true}),
    supabase.from("couple_memberships").select("*",{count:"exact",head:true}).eq("couple_id",membership.couple_id)
  ]);

  const allRows=monthRows??[];
  const sharedExpenseIds = allRows.filter(x=>x.kind==="expense"&&x.visibility==="shared").map(x=>x.id);
  const {data:mySharedParts} = sharedExpenseIds.length ? await supabase.from("expense_shares").select("transaction_id,planned_amount").eq("member_user_id",user.id).in("transaction_id",sharedExpenseIds) : {data:[]};
  const visibleMonth=allRows.filter(x=>x.occurred_on>=monthStart&&x.occurred_on<=monthEnd);
  const incomes=visibleMonth.filter(x=>x.kind==="income"&&x.status==="paid").reduce((s,x)=>s+Number(x.amount),0);
  const personalExpenses=visibleMonth.filter(x=>x.kind==="expense"&&x.status==="paid"&&x.visibility==="private"&&x.owner_user_id===user.id).reduce((s,x)=>s+Number(x.amount),0);
  const sharedExpenses=visibleMonth.filter(x=>x.kind==="expense"&&x.status==="paid"&&x.visibility==="shared").reduce((s,x)=>s+Number(x.amount),0);
  const mySharedPaid=(mySharedParts??[]).filter(part=>visibleMonth.some(x=>x.id===part.transaction_id&&x.status==="paid")).reduce((s,x)=>s+Number(x.planned_amount),0);
  const expenses=personalExpenses+mySharedPaid;

  const balance=incomes-expenses;
  const chartMonths=Array.from({length:6},(_,i)=>{
    const date=new Date(Date.UTC(localYear,localMonth-1-5+i,1));
    const key=date.getUTCFullYear()+"-"+String(date.getUTCMonth()+1).padStart(2,"0");
    const rows=allRows.filter(x=>String(x.occurred_on).startsWith(key)&&x.status==="paid");
    return {label:date.toLocaleDateString("pt-BR",{month:"short",timeZone:"UTC"}).replace(".",""),income:rows.filter(x=>x.kind==="income").reduce((s,x)=>s+Number(x.amount),0),expense:rows.filter(x=>x.kind==="expense").reduce((s,x)=>s+Number(x.amount),0)};
  });
  const chartMax=Math.max(1,...chartMonths.flatMap(x=>[x.income,x.expense]));
  const firstName=user.user_metadata?.display_name?.split(" ")[0] || user.email?.split("@")[0] || "Olá";
  const todayLabel=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",weekday:"long",day:"numeric",month:"long"}).format(now);
  const upcoming=upcomingRows??[];

  const cards=[
    {label:"Minhas receitas",value:money.format(incomes),note:"Somente minhas entradas",icon:"💰",className:"positive"},
    {label:"Meus gastos",value:money.format(personalExpenses),note:"Despesas pessoais pagas",icon:"🔒",className:""},
    {label:"Nossos gastos compartilhados",value:money.format(sharedExpenses),note:"Total das despesas compartilhadas",icon:"💛",className:""},
    {label:"Saldo pessoal",value:money.format(balance),note:"Minha receita menos minha parte dos gastos",icon:"🐷",className:""}
  ];  return <main className="dashboard">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">N</div><div className="brand-name">nosso <span>dinheiro</span></div></div>
      <div className="nav-label">MENU PRINCIPAL</div>
      <nav className="nav">
        <Link className="nav-item active" href="/"><span className="nav-icon">⌂</span>Visão geral</Link>
        <a className="nav-item" href="/lancamentos?scope=personal"><span className="nav-icon">🔒</span>Meus gastos</a>
        <a className="nav-item" href="/lancamentos?scope=shared"><span className="nav-icon">💛</span>Nosso</a>
        <a className="nav-item" href="/lancamentos?tipo=receita"><span className="nav-icon">↗</span>Receitas</a>
        <a className="nav-item" href="/acerto"><span className="nav-icon">✓</span>Acerto de contas</a>
        <a className="nav-item" href="/recorrentes"><span className="nav-icon">↻</span>Recorrentes</a>
        <a className="nav-item" href="/categorias"><span className="nav-icon">♡</span>Categorias</a>
        <a className="nav-item" href="/graficos"><span className="nav-icon">▥</span>Gráficos</a>
        <a className="nav-item" href="/casal"><span className="nav-icon">◎</span>Espaço do casal</a>
      </nav>
      <div className="sidebar-bottom"><div className="nav-label">PREFERÊNCIAS</div><nav className="nav"><a className="nav-item" href="/perfil"><span className="nav-icon">🐤</span>Meu perfil</a><a className="nav-item" href="/casal"><span className="nav-icon">⚙</span>Configurações</a></nav></div>
    </aside>
    <section className="main">
      <header className="topbar"><div><div className="eyebrow">{todayLabel}</div><h1>Visão geral</h1></div><div className="top-actions"><div className="avatar-pair"><div className="avatar one">{firstName.slice(0,1).toUpperCase()}</div><div className="avatar two">{members===2?"♥":"+"}</div></div></div></header>
      <div className="welcome"><h1>Olá, {firstName}! 👋</h1><p>Acompanhe a saúde financeira do espaço de vocês.</p></div>
      <div className="grid stats">{cards.map(card=><article className="card" key={card.label}><div className="stat-head"><span>{card.label}</span><span className="stat-icon">{card.icon}</span></div><div className="stat-value">{card.value}</div><div className="stat-foot">{card.note}</div></article>)}</div>
      <div className="grid content-grid">
        <div className="grid">
          <article className="card balance-card"><div className="balance-label">Resultado financeiro do mês</div><div className="balance-value">{money.format(balance)}</div><div className="balance-foot"><span>{balance>=0?"↗":"↘"}</span><span>Considera apenas receitas e despesas pagas</span></div></article>
          <article className="card"><div className="card-title-row"><div><div className="eyebrow">ÚLTIMOS 6 MESES</div><div className="card-title">Receitas x despesas pagas</div></div></div>
            <div style={{display:"grid",gap:14,marginTop:18}}>{chartMonths.map((item,i)=><div key={i}>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:6,color:"var(--muted,#9aa8b8)"}}><strong style={{textTransform:"capitalize"}}>{item.label}</strong><span>+ {money.format(item.income)} · − {money.format(item.expense)}</span></div>
              <div style={{display:"grid",gap:5}}><div style={{height:7,background:"rgba(70,190,130,.13)",borderRadius:8,overflow:"hidden"}}><div style={{height:"100%",width:(item.income/chartMax*100)+"%",background:"#48c78e",borderRadius:8}} /></div><div style={{height:7,background:"rgba(240,100,100,.13)",borderRadius:8,overflow:"hidden"}}><div style={{height:"100%",width:(item.expense/chartMax*100)+"%",background:"#ef7777",borderRadius:8}} /></div></div>
            </div>)}</div><div style={{display:"flex",gap:16,marginTop:16,fontSize:12,color:"var(--muted,#9aa8b8)"}}><span>🟢 Receitas recebidas</span><span>🔴 Despesas pagas</span></div>
          </article>
          <article className="card"><div className="card-title-row"><div><div className="eyebrow">HISTÓRICO RECENTE</div><div className="card-title">Movimentações</div></div><a className="card-link" href="/lancamentos">Ver todos →</a></div>
            {!recentRows?.length?<p className="dashboard-empty">Nenhum lançamento cadastrado. Comece adicionando uma receita ou despesa.</p>:
              <div className="transactions">{recentRows.map(item=><div className="transaction" key={item.id}><div className="transaction-icon">{item.kind==="income"?"↗":"↘"}</div><div className="transaction-info"><div className="transaction-name">{item.description}</div><div className="transaction-meta">{dateBR(item.occurred_on)} · {item.visibility==="private"?"Pessoal":"Compartilhada"} · {item.status==="paid"?"Concluído":"Pendente"}</div></div><div className={"transaction-amount "+(item.kind==="income"?"positive":"negative")}>{item.kind==="income"?"+":"−"} {money.format(Number(item.amount))}</div></div>)}</div>}
          </article>
        </div>
        <div className="grid">
          <article className="card"><div className="card-title-row"><div className="card-title">Ações rápidas</div></div><div className="quick-actions"><a className="quick-action" href="/lancamentos?tipo=salario"><span>▣</span>Meu salário (privado)</a><a className="quick-action" href="/lancamentos?tipo=receita"><span>＋</span>Nova receita</a><a className="quick-action" href="/lancamentos?tipo=despesa"><span>－</span>Nova despesa</a><a className="quick-action" href="/casal"><span>♡</span>Espaço do casal</a></div></article>
          <article className="card"><div className="card-title-row"><div className="card-title">Participação no espaço</div><a className="card-link" href="/casal">Detalhes</a></div><div className="member-status"><strong>{members??0} de 2 participantes</strong><p>{members===2?"Os dois usuários estão conectados.":"Convide a outra pessoa para compartilhar as finanças."}</p></div>{members!==2&&<a className="auth-submit member-invite" href="/casal">Convidar parceiro <span>→</span></a>}</article>
          <article className="card"><div className="card-title-row"><div className="card-title">Próximas contas a vencer</div><a className="card-link" href="/lancamentos?proximos=7">Ver todas →</a></div>{!upcoming.length?<p className="dashboard-empty">Nenhuma conta nos próximos 7 dias. 💛</p>:upcoming.map(item=><div className="transaction" key={item.id}><div className="transaction-icon">◷</div><div className="transaction-info"><div className="transaction-name">{item.description}</div><div className="transaction-meta">{dateBR(item.occurred_on)} · {item.visibility==="shared"?"💛 Compartilhada":"🔒 Pessoal"} {item.recurring_expense_id?"· 🔁":""}</div></div><div className="transaction-amount negative">{money.format(Number(item.amount))}</div></div>)}</article>
        </div>
      </div>
    </section>

  <MobileNav active="home"/>
  </main>;
}
