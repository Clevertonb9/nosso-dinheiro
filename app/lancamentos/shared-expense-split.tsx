"use client";

import { useState } from "react";

type Props = {
  firstName: string;
  secondName: string;
  currentIndex: number;
};

const money = new Intl.NumberFormat("pt-BR", {style:"currency",currency:"BRL"});

export default function SharedExpenseSplit({firstName,secondName,currentIndex}:Props) {
  const [amount,setAmount]=useState("");
  const [first,setFirst]=useState("");
  const [second,setSecond]=useState("");
  const total=Number(amount)||0;
  const firstValue=Number(first)||0;
  const secondValue=Number(second)||0;
  const cents=(value:number)=>Math.round(value*100);
  const difference=cents(total)-cents(firstValue+secondValue);
  const valid=total>0&&difference===0;
  const percentFirst=total>0?Math.min(100,Math.max(0,firstValue/total*100)):0;
  const percentSecond=total>0?Math.min(100,Math.max(0,secondValue/total*100)):0;
  const firstLabel=firstName||"Pessoa 1";
  const secondLabel=secondName||"Pessoa 2";

  function equalSplit(){
    const half=Math.round(cents(total)/2)/100;
    setFirst(half.toFixed(2));
    setSecond(((cents(total)-cents(half))/100).toFixed(2));
  }
  function currentPaysAll(){
    if(currentIndex===0){setFirst(total.toFixed(2));setSecond("0.00");}
    else{setFirst("0.00");setSecond(total.toFixed(2));}
  }
  function partnerPaysAll(){
    if(currentIndex===0){setFirst("0.00");setSecond(total.toFixed(2));}
    else{setFirst(total.toFixed(2));setSecond("0.00");}
  }

  return <div className="shared-split-editor">
    <label>Valor total (R$)<input name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" value={amount} onChange={e=>setAmount(e.target.value)} required/></label>
    <input type="hidden" name="share_one" value={first}/>
    <input type="hidden" name="share_two" value={second}/>
    <div className="shared-split-heading"><strong>Como será dividido?</strong><small>Se a despesa for compartilhada, a soma precisa ser igual ao total.</small></div>
    <div className="shared-split-quick">
      <button type="button" onClick={equalSplit}>Dividir igual</button>
      <button type="button" onClick={currentPaysAll}>Eu pago tudo</button>
      <button type="button" onClick={partnerPaysAll}>{currentIndex===0?secondLabel:firstLabel} paga tudo</button>
      <button type="button" onClick={()=>{setFirst("");setSecond("");}}>Personalizar</button>
    </div>
    <div className="launch-split-grid">
      <label>{firstLabel} (R$)<input type="number" min="0" step="0.01" placeholder="0,00" value={first} onChange={e=>setFirst(e.target.value)}/></label>
      <label>{secondLabel} (R$)<input type="number" min="0" step="0.01" placeholder="0,00" value={second} onChange={e=>setSecond(e.target.value)}/></label>
    </div>
    <div className="shared-split-bar" role="img" aria-label={firstLabel+": "+percentFirst.toFixed(0)+" por cento; "+secondLabel+": "+percentSecond.toFixed(0)+" por cento"}>
      <i style={{width:percentFirst+"%"}}/><i style={{width:percentSecond+"%"}}/>
    </div>
    <div className="shared-split-summary">
      <span>{firstLabel}: {money.format(firstValue)}</span>
      <span>{secondLabel}: {money.format(secondValue)}</span>
    </div>
    <p className={valid?"shared-split-valid":"shared-split-warning"}>{total<=0?"Informe o valor total para calcular a divisão.":valid?"✓ Divisão confere com o valor total.":difference>0?"Faltam "+money.format(difference/100)+" para completar a divisão.":"A divisão excede o total em "+money.format(Math.abs(difference)/100)+"."}</p>
  </div>;
}
