const stats = [
  { label: "Saldo do casal", value: "R$ 8.450,00", note: "Disponível neste mês", icon: "◈" },
  { label: "Receitas do mês", value: "R$ 12.800,00", note: "+8,2% em relação ao mês passado", icon: "↗", trend: "positive" },
  { label: "Despesas do mês", value: "R$ 4.350,00", note: "34% da renda mensal", icon: "↘" },
  { label: "Contas a vencer", value: "R$ 1.280,00", note: "Próximos 7 dias", icon: "▣" }
];

const transactions = [
  { icon: "🛒", name: "Supermercado", meta: "Hoje · Compartilhada", amount: "- R$ 386,40", type: "negative" },
  { icon: "💼", name: "Salário", meta: "Ontem · Pessoal", amount: "+ R$ 4.800,00", type: "positive" },
  { icon: "💡", name: "Conta de energia", meta: "01 dez · Compartilhada", amount: "- R$ 218,70", type: "negative" },
  { icon: "🚗", name: "Combustível", meta: "30 nov · Pessoal", amount: "- R$ 150,00", type: "negative" }
];

const bars = [42, 66, 50, 78, 58, 88, 64];

export default function Home() {
  return (
    <main className="dashboard">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">N</div><div className="brand-name">nosso <span>dinheiro</span></div></div>
        <div className="nav-label">MENU PRINCIPAL</div>
        <nav className="nav">
          <a className="nav-item active" href="#"><span className="nav-icon">⌂</span>Visão geral</a>
          <a className="nav-item" href="#"><span className="nav-icon">⇄</span>Lançamentos</a>
          <a className="nav-item" href="#"><span className="nav-icon">▤</span>Contas e cartões</a>
          <a className="nav-item" href="#"><span className="nav-icon">◎</span>Metas do casal</a>
          <a className="nav-item" href="#"><span className="nav-icon">▥</span>Relatórios</a>
          <a className="nav-item" href="#"><span className="nav-icon">▦</span>Calendário</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="nav-label">PREFERÊNCIAS</div>
          <nav className="nav"><a className="nav-item" href="#"><span className="nav-icon">⚙</span>Configurações</a></nav>
          <a className="couple-card" href="/casal"><div className="couple-title">Espaço do casal ↗</div><div className="couple-sub">Criar espaço, convidar ou conectar a outra pessoa.</div></a>
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div><div className="eyebrow">Sexta-feira, 4 de dezembro</div><h1>Visão geral</h1></div>
          <div className="top-actions"><button className="icon-button" aria-label="Notificações">♧</button><div className="avatar-pair"><div className="avatar one">B</div><div className="avatar two">A</div></div></div>
        </header>

        <div className="welcome"><h1>Bom dia! 👋</h1><p>Acompanhem como está a saúde financeira de vocês.</p></div>

        <div className="grid stats">
          {stats.map((stat) => <article className="card" key={stat.label}>
            <div className="stat-head"><span>{stat.label}</span><span className="stat-icon">{stat.icon}</span></div>
            <div className="stat-value">{stat.value}</div>
            <div className="stat-foot">{stat.trend && <span className="positive">↑ </span>}{stat.note}</div>
          </article>)}
        </div>

        <div className="grid content-grid">
          <div className="grid">
            <article className="card balance-card">
              <div className="balance-label">Patrimônio disponível do casal</div>
              <div className="balance-value">R$ 8.450,00</div>
              <div className="balance-foot"><span>↗</span><span>Saldo consolidado de vocês neste mês</span></div>
            </article>
            <article className="card">
              <div className="card-title-row"><div className="card-title">Fluxo financeiro</div><div className="legend"><span><i className="dot"></i>Receitas</span><span><i className="dot expense"></i>Despesas</span></div></div>
              <div className="chart-placeholder">{bars.map((height, i) => <div className="bar-group" key={i}><div className="bar income" style={{ height: height + "%" }}></div><div className="bar" style={{ height: (100 - height) * .62 + "%" }}></div></div>)}</div>
              <div className="chart-labels"><span>Jul</span><span>Ago</span><span>Set</span><span>Out</span><span>Nov</span><span>Dez</span><span>Jan</span></div>
            </article>
            <article className="card">
              <div className="card-title-row"><div className="card-title">Últimos lançamentos</div><a className="card-link" href="#">Ver todos →</a></div>
              <div className="transactions">{transactions.map((item) => <div className="transaction" key={item.name}>
                <div className="transaction-icon">{item.icon}</div><div className="transaction-info"><div className="transaction-name">{item.name}</div><div className="transaction-meta">{item.meta}</div></div><div className={"transaction-amount " + item.type}>{item.amount}</div>
              </div>)}</div>
            </article>
          </div>
          <div className="grid">
            <article className="card">
              <div className="card-title-row"><div className="card-title">Ações rápidas</div></div>
              <div className="quick-actions">
                <button className="quick-action"><span>＋</span>Nova receita</button>
                <button className="quick-action"><span>－</span>Nova despesa</button>
                <button className="quick-action"><span>⇄</span>Transferência</button>
              </div>
            </article>
            <article className="card">
              <div className="card-title-row"><div className="card-title">Divisão das despesas</div><a className="card-link" href="#">Detalhes</a></div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: 12 }}><span style={{ color: "var(--muted)" }}>Bruno</span><strong>50%</strong></div>
              <div style={{ height: 8, background: "#e9edf3", borderRadius: 10, overflow: "hidden", marginBottom: 15 }}><div style={{ width: "50%", height: "100%", background: "#3478f6", borderRadius: 10 }} /></div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: 12 }}><span style={{ color: "var(--muted)" }}>Ana</span><strong>50%</strong></div>
              <div style={{ height: 8, background: "#e9edf3", borderRadius: 10, overflow: "hidden" }}><div style={{ width: "50%", height: "100%", background: "#8bb2ff", borderRadius: 10 }} /></div>
              <p style={{ color: "var(--muted)", fontSize: 10, margin: "15px 0 0" }}>Divisão ilustrativa · Ajustável nas configurações do casal</p>
            </article>
            <article className="card">
              <div className="card-title-row"><div className="card-title">Próximos vencimentos</div><a className="card-link" href="#">Calendário</a></div>
              <div className="transaction"><div className="transaction-icon">💡</div><div className="transaction-info"><div className="transaction-name">Energia elétrica</div><div className="transaction-meta">05 dez · Em 2 dias</div></div><div className="transaction-amount">R$ 218,70</div></div>
              <div className="transaction"><div className="transaction-icon">🌐</div><div className="transaction-info"><div className="transaction-name">Internet</div><div className="transaction-meta">08 dez · Em 5 dias</div></div><div className="transaction-amount">R$ 109,90</div></div>
            </article>
          </div>
        </div>
      </section>

      <nav className="mobile-nav"><a href="#"><span>⌂</span>Início</a><a href="#"><span>⇄</span>Lançamentos</a><a href="#"><span>◎</span>Metas</a><a href="#"><span>▥</span>Relatórios</a><a href="#"><span>⚙</span>Ajustes</a></nav>
    </main>
  );
}
