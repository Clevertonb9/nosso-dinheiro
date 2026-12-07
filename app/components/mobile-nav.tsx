type Item = { key: string; href: string; icon: string; label: string };

const items: Item[] = [
  {key:"home",href:"/",icon:"⌂",label:"Início"},
  {key:"personal",href:"/lancamentos?scope=personal",icon:"🔒",label:"Meus"},
  {key:"add",href:"/lancamentos",icon:"+",label:"Adicionar"},
  {key:"shared",href:"/lancamentos?scope=shared",icon:"💛",label:"Nosso"},
  {key:"settlement",href:"/acerto",icon:"✓",label:"Acerto"},
  {key:"income",href:"/lancamentos?tipo=receita",icon:"↗",label:"Receitas"},
  {key:"recurring",href:"/recorrentes",icon:"↻",label:"Recorrentes"},
  {key:"charts",href:"/graficos",icon:"▥",label:"Gráficos"},
];

export default function MobileNav({active}:{active:string}) {
  return <nav className="mobile-bottom-nav" aria-label="Navegação principal">
    {items.map(item=><a key={item.key} href={item.href} className={active===item.key?"active":""}>
      <span>{item.icon}</span><small>{item.label}</small>
    </a>)}
  </nav>;
}
