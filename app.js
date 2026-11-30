const brl = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const TIPOS = { cash: "Carteira", checking: "Conta corrente", savings: "Poupança", digital: "Conta digital", investment: "Investimento", other: "Outra" };
const PADRAO = [["Moradia","expense"],["Mercado","expense"],["Transporte","expense"],["Saúde","expense"],["Educação","expense"],["Lazer","expense"],["Contas","expense"],["Outros","expense"],["Salário","income"],["Extras","income"],["Outras receitas","income"]];
let contas = [], cats = [];
const msgx = (id, t, ok) => { $(id).textContent = t; $(id).className = "msg " + (ok ? "ok" : "erro"); };
const el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };

document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button").forEach(x => x.removeAttribute("aria-current")); b.setAttribute("aria-current", "true");
  ["contas", "lanc", "orc", "pagar", "cartoes", "compras", "metas", "rel", "fam", "plano"].forEach(m => $("mod-" + m).hidden = b.dataset.mod !== m);
  ({ contas: listarContas, lanc: listarLanc, orc: listarOrc, pagar: listarPagar, cartoes: listarCartoes, compras: listarCompras, metas: listarMetas, rel: listarRel, fam: listarFamilia, plano: listarPlano })[b.dataset.mod]();
});

async function carregarBase() {
  const a = await sb.from("accounts").select("id,name,account_type,initial_balance_cents").eq("family_id", GFF.familia).eq("active", true).order("created_at");
  contas = a.error ? [] : a.data;
  let c = await sb.from("categories").select("id,name,category_type").eq("family_id", GFF.familia).eq("active", true).order("name");
  if (!c.error && !c.data.length) {
    await sb.from("categories").insert(PADRAO.map(([name, category_type]) => ({ family_id: GFF.familia, name, category_type, color: "#0F6B5C" })));
    c = await sb.from("categories").select("id,name,category_type").eq("family_id", GFF.familia).eq("active", true).order("name");
  }
  cats = c.error ? [] : c.data;
  const ck = "gff_base_" + GFF.familia;
  if (!a.error && !c.error) { try { localStorage.setItem(ck, JSON.stringify({ contas, cats })); } catch {} }
  else { try { const k = JSON.parse(localStorage.getItem(ck) || "null"); if (k) { contas = k.contas; cats = k.cats; return true; } } catch {} }
  return !a.error;
}
async function movimentos() {
  const { data, error } = await sb.from("transactions").select("account_id,transaction_type,amount_cents").eq("family_id", GFF.familia);
  if (error) return null;
  const s = {}; (data || []).forEach(t => { s[t.account_id] = (s[t.account_id] || 0) + (t.transaction_type === "income" ? 1 : t.transaction_type === "expense" ? -1 : 0) * Number(t.amount_cents); });
  return s;
}
async function listarContas() {
  const ok = await carregarBase(); const box = $("lista"); box.innerHTML = "";
  if (!ok) { box.append(el("div", "Não foi possível carregar as contas.", "vazio")); return; }
  let mov = await movimentos(); const sk = "gff_saldos_" + GFF.familia;
  if (mov) { try { localStorage.setItem(sk, JSON.stringify(mov)); } catch {} }
  else { try { mov = JSON.parse(localStorage.getItem(sk) || "{}"); } catch { mov = {}; } box.append(el("div", "Sem internet: saldos da última vez que o app abriu com conexão.", "vazio")); }
  let total = 0;
  if (!contas.length) box.append(el("div", "Nenhuma conta ainda. Adicione a primeira abaixo.", "vazio"));
  contas.forEach(c => {
    const saldo = Number(c.initial_balance_cents) + (mov[c.id] || 0); total += saldo;
    const d = el("div", null, "item"), i = el("div");
    i.append(el("b", c.name), el("div", TIPOS[c.account_type] || c.account_type, "mut"));
    d.append(i, el("span", brl(saldo / 100), "v" + (saldo < 0 ? " neg" : "")));
    if (GFF.papel === "owner") {
      const x = el("button", "Excluir"); x.setAttribute("aria-label", "Excluir conta " + c.name);
      x.onclick = async () => {
        if (!confirm("Excluir a conta " + c.name + "?")) return;
        const r = await sb.from("accounts").delete().eq("id", c.id);
        if (r.error) alert("Esta conta tem lançamentos e não pode ser excluída."); else listarContas();
      };
      d.append(x);
    }
    box.append(d);
  });
  $("total").textContent = brl(total / 100);
}
$("f-conta").onsubmit = async e => {
  e.preventDefault();
  const { error } = await sb.from("accounts").insert({ family_id: GFF.familia, created_by: GFF.userId, name: $("c-nome").value.trim(), account_type: $("c-tipo").value, initial_balance_cents: Math.round(Number($("c-saldo").value) * 100) });
  msgx("m-conta", error ? "Não foi possível salvar a conta." : "Conta adicionada.", !error);
  if (!error) { e.target.reset(); listarContas(); }
};

function preencherSelects() {
  const t = $("x-tipo").value;
  $("x-conta").innerHTML = ""; contas.forEach(c => { const o = el("option", c.name); o.value = c.id; $("x-conta").append(o); });
  $("x-cat").innerHTML = ""; cats.filter(c => c.category_type === t || c.category_type === "both").forEach(c => { const o = el("option", c.name); o.value = c.id; $("x-cat").append(o); });
}
$("x-tipo").onchange = preencherSelects;
async function listarLanc() {
  await carregarBase(); preencherSelects();
  if (!$("x-data").value) $("x-data").value = new Date().toLocaleDateString("sv-SE");
  const ini = iso(lmes), fimL = iso(new Date(lmes.getFullYear(), lmes.getMonth() + 1, 0)); $("l-mes").textContent = lmes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  let { data, error } = await sb.from("transactions").select("id,account_id,category_id,transaction_type,amount_cents,description,transaction_date").eq("family_id", GFF.familia).gte("transaction_date", ini).lte("transaction_date", fimL).order("transaction_date", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  const box = $("l-lanc"); box.innerHTML = ""; const ck = "gff_lanc_" + GFF.familia + "_" + ini.slice(0, 7);
  if (error) { try { const c = localStorage.getItem(ck); if (c) { data = JSON.parse(c); error = null; $("l-mes").textContent += " (dados salvos)"; } } catch {} }
  else { try { localStorage.setItem(ck, JSON.stringify(data)); } catch {} }
  if (error) { box.append(el("div", "Não foi possível carregar os lançamentos.", "vazio")); return; }
  (await filaAll().catch(() => [])).filter(q => q.payload.family_id === GFF.familia && q.payload.transaction_date >= ini && q.payload.transaction_date <= fimL).forEach(q => {
    const d = el("div", null, "item prox"), i = el("div"); i.style.flex = "1";
    i.append(el("b", q.payload.description), el("div", "Pendente de envio · " + brl(q.payload.amount_cents / 100) + (q.erro ? " · erro: " + q.erro : ""), "mut"));
    const x = el("button", "Descartar"); x.onclick = async () => { if (confirm("Descartar este lançamento pendente?")) { await filaDel(q.id); faixa(); listarLanc(); } };
    d.append(i, x); box.append(d);
  });
  let rec = 0, des = 0;
  if (!data.length) box.append(el("div", "Nenhum lançamento neste mês.", "vazio"));
  data.forEach(t => {
    const v = Number(t.amount_cents) / 100, inc = t.transaction_type === "income";
    if (inc) rec += v; else if (t.transaction_type === "expense") des += v;
    const cat = cats.find(c => c.id === t.category_id), cont = contas.find(c => c.id === t.account_id);
    const d = el("div", null, "item"), i = el("div");
    i.append(el("b", t.description), el("div", [t.transaction_date.split("-").reverse().join("/"), cat && cat.name, cont && cont.name].filter(Boolean).join(" · "), "mut"));
    const r = el("div"); r.append(el("span", (inc ? "+ " : "− ") + brl(v), "v" + (inc ? " pos" : " neg")));
    const x = el("button", "Excluir"); x.setAttribute("aria-label", "Excluir lançamento " + t.description);
    x.onclick = async () => { if (confirm("Excluir este lançamento?")) { await sb.from("transactions").delete().eq("id", t.id); listarLanc(); } };
    const ed = el("button", "Editar"); ed.style.color = "var(--pri)"; ed.onclick = () => editarLanc(t);
    d.append(i, r, ed, x); box.append(d);
  });
  $("r-rec").textContent = brl(rec); $("r-des").textContent = brl(des);
}
$("f-lanc").onsubmit = async e => {
  e.preventDefault();
  if (!$("x-conta").value || !$("x-cat").value) return msgx("m-lanc", "Cadastre uma conta antes de lançar.");
  const payload = { id: crypto.randomUUID(), family_id: GFF.familia, created_by: GFF.userId, account_id: $("x-conta").value, category_id: $("x-cat").value, transaction_type: $("x-tipo").value, amount_cents: Math.round(Number($("x-valor").value) * 100), description: $("x-desc").value.trim(), payment_method: "other", transaction_date: $("x-data").value };
  const r = navigator.onLine ? await sb.from("transactions").insert(payload) : { error: { message: "offline" } };
  if (r.error && (!navigator.onLine || isNet(r.error))) {
    await filaAdd({ id: payload.id, payload, criado: Date.now() });
    msgx("m-lanc", "Sem internet: lançamento salvo no aparelho. Será enviado quando a conexão voltar.", true);
  } else if (r.error) { console.error(r.error); return msgx("m-lanc", "Não foi possível salvar: " + r.error.message); }
  else msgx("m-lanc", "Lançamento salvo.", true);
  $("x-valor").value = ""; $("x-desc").value = ""; faixa(); listarLanc();
};

let orcs = [];
function mesAtual() {
  const d = new Date(), y = d.getFullYear(), m = d.getMonth(), f = x => x.toLocaleDateString("sv-SE");
  return { ini: f(new Date(y, m, 1)), fim: f(new Date(y, m + 1, 0)), nome: d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) };
}
async function listarOrc() {
  await carregarBase(); const mes = mesAtual(); $("o-mes").textContent = mes.nome;
  const exp = cats.filter(c => c.category_type !== "income");
  $("o-cat").innerHTML = ""; exp.forEach(c => { const o = el("option", c.name); o.value = c.id; $("o-cat").append(o); });
  const [b, t] = await Promise.all([
    sb.from("budgets").select("id,category_id,amount_cents").eq("family_id", GFF.familia).eq("period_start", mes.ini),
    sb.from("transactions").select("category_id,amount_cents").eq("family_id", GFF.familia).eq("transaction_type", "expense").gte("transaction_date", mes.ini).lte("transaction_date", mes.fim)
  ]);
  const box = $("l-orc"); box.innerHTML = "";
  if (b.error || t.error) { box.append(el("div", "Não foi possível carregar o orçamento.", "vazio")); return; }
  orcs = b.data; const gasto = {}; t.data.forEach(x => gasto[x.category_id] = (gasto[x.category_id] || 0) + Number(x.amount_cents));
  if (!orcs.length) box.append(el("div", "Nenhum limite definido para este mês. Defina o primeiro abaixo.", "vazio"));
  orcs.forEach(o => {
    const cat = cats.find(c => c.id === o.category_id), g = gasto[o.category_id] || 0, lim = Number(o.amount_cents), p = lim ? g / lim * 100 : (g ? 100 : 0);
    const estado = p >= 100 ? "estourou" : p >= 80 ? "aviso" : "ok";
    const d = el("div", null, "item orc " + estado), i = el("div"); i.style.flex = "1";
    i.append(el("b", cat ? cat.name : "Categoria"), el("div", brl(g / 100) + " de " + brl(lim / 100) + " · " + Math.round(p) + "%" + (p >= 100 ? " — limite estourado" : p >= 80 ? " — atenção" : ""), "mut"));
    const bar = el("div", null, "barra"), fill = el("div"); fill.style.width = Math.min(p, 100) + "%"; bar.append(fill); i.append(bar);
    const x = el("button", "Remover"); x.setAttribute("aria-label", "Remover limite de " + (cat ? cat.name : "categoria"));
    x.onclick = async () => { await sb.from("budgets").delete().eq("id", o.id); listarOrc(); };
    d.append(i, x); box.append(d);
  });
}
$("f-orc").onsubmit = async e => {
  e.preventDefault(); const mes = mesAtual(), cid = $("o-cat").value, cat = cats.find(c => c.id === cid);
  const cents = Math.round(Number($("o-valor").value) * 100), ex = orcs.find(o => o.category_id === cid);
  const r = ex ? await sb.from("budgets").update({ amount_cents: cents }).eq("id", ex.id)
    : await sb.from("budgets").insert({ family_id: GFF.familia, category_id: cid, name: cat.name, amount_cents: cents, period_start: mes.ini, period_end: mes.fim });
  if (r.error) { console.error(r.error); return msgx("m-orc", "Não foi possível salvar: " + r.error.message); }
  msgx("m-orc", "Limite salvo.", true); $("o-valor").value = ""; listarOrc();
};

let pm = new Date(); pm = new Date(pm.getFullYear(), pm.getMonth(), 1); let pdia = null;
const iso = d => d.toLocaleDateString("sv-SE");
const entre = (a, b) => (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
$("p-ant").onclick = () => { pm = new Date(pm.getFullYear(), pm.getMonth() - 1, 1); pdia = null; listarPagar(); };
$("p-prox").onclick = () => { pm = new Date(pm.getFullYear(), pm.getMonth() + 1, 1); pdia = null; listarPagar(); };
$("p-tipo").onchange = () => $("p-parc-w").hidden = $("p-tipo").value !== "parc";
async function listarPagar() {
  await carregarBase();
  $("p-mes").textContent = pm.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const sel = $("p-conta").value;
  $("p-conta").innerHTML = ""; contas.forEach(c => { const o = el("option", c.name); o.value = c.id; $("p-conta").append(o); }); if (sel) $("p-conta").value = sel;
  if (!$("p-cat").options.length) cats.filter(c => c.category_type !== "income").forEach(c => { const o = el("option", c.name); o.value = c.id; $("p-cat").append(o); });
  if (!$("p-inicio").value) $("p-inicio").value = iso(new Date()).slice(0, 7);
  const ini = iso(pm), ult = new Date(pm.getFullYear(), pm.getMonth() + 1, 0), fim = iso(ult);
  const [b, t] = await Promise.all([
    sb.from("recurring_bills").select("id,name,category_id,amount_cents,due_day,start_date,installments").eq("family_id", GFF.familia).eq("active", true).eq("frequency", "monthly"),
    sb.from("transactions").select("description").eq("family_id", GFF.familia).eq("transaction_type", "expense").gte("transaction_date", ini).lte("transaction_date", fim)
  ]);
  const box = $("l-pagar"), cal = $("p-cal"); box.innerHTML = ""; cal.innerHTML = "";
  if (b.error || t.error) { box.append(el("div", "Não foi possível carregar. Se o erro persistir, rode o SQL das colunas start_date e installments.", "vazio")); return; }
  const pagas = new Set(t.data.map(x => (x.description || "").trim().toLowerCase()));
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  let lista = [];
  b.data.forEach(x => {
    const n = x.start_date ? entre(new Date(x.start_date + "T00:00:00"), pm) : 0;
    if (n < 0 || (x.installments && n >= x.installments)) return;
    const dia = Math.min(x.due_day, ult.getDate()), venc = new Date(pm.getFullYear(), pm.getMonth(), dia);
    const dias = Math.round((venc - hoje) / 86400000), paga = pagas.has(x.name.trim().toLowerCase());
    lista.push({ ...x, dia, dias, paga, venc, parcela: x.installments ? (n + 1) + "/" + x.installments : null, st: paga ? "paga" : dias < 0 ? "venc" : dias <= 7 ? "prox" : "" });
  });
  lista.sort((x, y) => x.paga - y.paga || x.dia - y.dia);
  "DSTQQSS".split("").forEach(d => cal.append(el("b", d)));
  for (let k = 0; k < pm.getDay(); k++) cal.append(el("div", null, "vz"));
  for (let d = 1; d <= ult.getDate(); d++) {
    const c = el("button", null, (hoje.getTime() === new Date(pm.getFullYear(), pm.getMonth(), d).getTime() ? "hoje " : "") + (pdia === d ? "sel" : ""));
    c.type = "button"; c.append(el("span", String(d)));
    const pt = el("span", null, "pt"); lista.filter(x => x.dia === d).forEach(x => pt.append(el("i", null, x.st))); c.append(pt);
    c.setAttribute("aria-label", "Dia " + d); c.onclick = () => { pdia = pdia === d ? null : d; listarPagar(); }; cal.append(c);
  }
  const vis = pdia ? lista.filter(x => x.dia === pdia) : lista;
  if (!vis.length) box.append(el("div", pdia ? "Nada vence no dia " + pdia + "." : "Nenhuma conta neste mês. Cadastre abaixo.", "vazio"));
  vis.forEach(x => {
    const txt = x.paga ? "Paga" : x.dias < 0 ? "Vencida há " + (-x.dias) + (x.dias === -1 ? " dia" : " dias") : x.dias === 0 ? "Vence hoje" : x.dias <= 7 ? "Vence em " + x.dias + (x.dias === 1 ? " dia" : " dias") : "";
    const d = el("div", null, "item " + x.st), i = el("div"); i.style.flex = "1";
    i.append(el("b", x.name), el("div", ["Dia " + x.dia, brl(Number(x.amount_cents || 0) / 100), x.parcela && "Parcela " + x.parcela, txt].filter(Boolean).join(" · "), "mut"));
    d.append(i);
    if (!x.paga) {
      const p = el("button", "Pagar"); p.style.color = "var(--pri)";
      p.onclick = async () => {
        if (!$("p-conta").value) return alert("Cadastre uma conta antes de pagar.");
        if (!confirm("Registrar pagamento de " + x.name + " (" + brl(Number(x.amount_cents || 0) / 100) + ")?")) return;
        const data = iso(pm) === iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1)) ? iso(hoje) : iso(x.venc);
        const r = await sb.from("transactions").insert({ family_id: GFF.familia, created_by: GFF.userId, account_id: $("p-conta").value, category_id: x.category_id, transaction_type: "expense", amount_cents: x.amount_cents, description: x.name, payment_method: "other", transaction_date: data });
        if (r.error) { console.error(r.error); alert("Não foi possível registrar: " + r.error.message); } else listarPagar();
      };
      d.append(p);
    }
    const rm = el("button", "Remover"); rm.setAttribute("aria-label", "Remover " + x.name);
    rm.onclick = async () => { if (confirm("Remover " + x.name + " de todos os meses?")) { await sb.from("recurring_bills").update({ active: false }).eq("id", x.id); listarPagar(); } };
    d.append(rm); box.append(d);
  });
}
$("f-pagar").onsubmit = async e => {
  e.preventDefault(); const parc = $("p-tipo").value === "parc" ? Number($("p-parc").value) : null;
  if (parc !== null && (!Number.isInteger(parc) || parc < 2)) return msgx("m-pagar", "Informe 2 ou mais parcelas.");
  const r = await sb.from("recurring_bills").insert({ family_id: GFF.familia, name: $("p-nome").value.trim(), category_id: $("p-cat").value, amount_cents: Math.round(Number($("p-valor").value) * 100), due_day: Number($("p-dia").value), frequency: "monthly", active: true, start_date: $("p-inicio").value + "-01", installments: parc });
  if (r.error) { console.error(r.error); return msgx("m-pagar", "Não foi possível salvar: " + r.error.message); }
  msgx("m-pagar", "Conta cadastrada.", true); const m = $("p-inicio").value; e.target.reset(); $("p-inicio").value = m; $("p-parc-w").hidden = true; listarPagar();
};

const dt = s => new Date(s + "T00:00:00");
function fatIni(c, d) { const y = d.getFullYear(), m = d.getMonth(), f = Math.min(c.closing_day, new Date(y, m + 1, 0).getDate()); return d.getDate() <= f ? new Date(y, m, 1) : new Date(y, m + 1, 1); }
function fatVenc(c, ref) { const y = ref.getFullYear(), m = ref.getMonth() + (c.due_day > c.closing_day ? 0 : 1); return new Date(y, m, Math.min(c.due_day, new Date(y, m + 1, 0).getDate())); }
const mesTxt = d => d.toLocaleDateString("pt-BR", { month: "short", year: "numeric" });
let kc = [], ki = [], kn = [], kp = [];
async function listarCartoes() {
  await carregarBase(); const f = GFF.familia;
  const [c, i, n, p] = await Promise.all([
    sb.from("credit_cards").select("id,name,issuer,credit_limit_cents,closing_day,due_day").eq("family_id", f).eq("active", true).order("created_at"),
    sb.from("invoices").select("id,credit_card_id,reference_month,total_amount_cents,due_date,status").eq("family_id", f).order("reference_month"),
    sb.from("installments").select("id,card_purchase_id,invoice_id,installment_number,amount_cents,status").eq("family_id", f).neq("status", "cancelled"),
    sb.from("card_purchases").select("id,credit_card_id,category_id,description,total_amount_cents,purchase_date,installment_count").eq("family_id", f)
  ]);
  const box = $("l-cartoes"); box.innerHTML = "";
  if (c.error || i.error || n.error || p.error) { box.append(el("div", "Não foi possível carregar os cartões.", "vazio")); return; }
  kc = c.data; ki = i.data; kn = n.data; kp = p.data;
  const sc = $("k-conta").value; $("k-conta").innerHTML = ""; contas.forEach(x => { const o = el("option", x.name); o.value = x.id; $("k-conta").append(o); }); if (sc) $("k-conta").value = sc;
  const s2 = $("k-cartao").value; $("k-cartao").innerHTML = ""; kc.forEach(x => { const o = el("option", x.name); o.value = x.id; $("k-cartao").append(o); }); if (s2) $("k-cartao").value = s2;
  if (!$("k-cat").options.length) cats.filter(x => x.category_type !== "income").forEach(x => { const o = el("option", x.name); o.value = x.id; $("k-cat").append(o); });
  if (!$("k-data").value) $("k-data").value = iso(new Date());
  if (!kc.length) { box.append(el("div", "Nenhum cartão cadastrado. Cadastre o primeiro abaixo.", "vazio")); return; }
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  kc.forEach(card => {
    const invs = ki.filter(x => x.credit_card_id === card.id), ids = new Set(invs.map(x => x.id));
    const usado = kn.filter(x => ids.has(x.invoice_id) && x.status === "pending").reduce((s, x) => s + Number(x.amount_cents), 0);
    const lim = Number(card.credit_limit_cents || 0), p = lim ? usado / lim * 100 : 0;
    const w = el("div"), h = el("div", null, "item orc " + (p >= 100 ? "estourou" : p >= 80 ? "aviso" : "")), inf = el("div"); inf.style.flex = "1";
    inf.append(el("b", card.name + (card.issuer ? " · " + card.issuer : "")), el("div", "Limite " + brl(lim / 100) + " · Usado " + brl(usado / 100) + " · Disponível " + brl((lim - usado) / 100), "mut"), el("div", "Fecha dia " + card.closing_day + " · Vence dia " + card.due_day, "mut"));
    const bar = el("div", null, "barra"), fl = el("div"); fl.style.width = Math.min(p, 100) + "%"; bar.append(fl); inf.append(bar);
    const rm = el("button", "Remover"); rm.setAttribute("aria-label", "Remover cartão " + card.name);
    rm.onclick = async () => { if (confirm("Remover o cartão " + card.name + "? As faturas continuam salvas.")) { await sb.from("credit_cards").update({ active: false }).eq("id", card.id); listarCartoes(); } };
    h.append(inf, rm); w.append(h);
    invs.sort((x, y) => x.reference_month < y.reference_month ? -1 : 1).forEach(inv => {
      const parc = kn.filter(x => x.invoice_id === inv.id), tot = parc.reduce((s, x) => s + Number(x.amount_cents), 0), pend = parc.filter(x => x.status === "pending").reduce((s, x) => s + Number(x.amount_cents), 0);
      const ref = dt(inv.reference_month), venc = dt(inv.due_date), fecha = new Date(ref.getFullYear(), ref.getMonth(), Math.min(card.closing_day, new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate()));
      const paga = inv.status === "paid", est = paga ? "Paga" : venc < hoje ? "Vencida" : hoje > fecha ? "Fechada" : "Aberta";
      const fw = el("div"), it = el("div", null, "item " + (paga ? "paga" : venc < hoje ? "venc" : "")), ii = el("div"); ii.style.flex = "1";
      ii.append(el("b", "Fatura " + mesTxt(ref)), el("div", brl(tot / 100) + " · vence " + venc.toLocaleDateString("pt-BR") + " · " + est, "mut"));
      const det = el("div"); det.hidden = true; det.style.cssText = "padding:6px 14px 10px;margin:-4px 0 8px";
      parc.forEach(x => { const pu = kp.find(q => q.id === x.card_purchase_id); det.append(el("div", (pu ? pu.description : "Compra") + " · " + x.installment_number + "/" + (pu ? pu.installment_count : "?") + " · " + brl(Number(x.amount_cents) / 100) + (x.status === "paid" ? " ✓" : ""), "mut")); });
      if (!parc.length) det.append(el("div", "Sem parcelas.", "mut"));
      const vb = el("button", "Ver"); vb.style.color = "var(--pri)"; vb.onclick = () => { det.hidden = !det.hidden; vb.textContent = det.hidden ? "Ver" : "Ocultar"; };
      it.append(ii, vb);
      if (!paga && pend > 0) { const pb = el("button", "Pagar"); pb.style.color = "var(--pri)"; pb.onclick = () => pagarFatura(inv, card, pend, mesTxt(ref)); it.append(pb); }
      fw.append(it, det); w.append(fw);
    });
    const cp = kp.filter(q => q.credit_card_id === card.id);
    if (cp.length) w.append(el("div", "Compras deste cartão", "mut"));
    cp.forEach(q => {
      const d = el("div", null, "item"), i = el("div"); i.style.flex = "1";
      i.append(el("b", q.description), el("div", q.installment_count + "x · total " + brl(Number(q.total_amount_cents) / 100) + (q.purchase_date ? " · " + dt(String(q.purchase_date).slice(0, 10)).toLocaleDateString("pt-BR") : ""), "mut"));
      const ed = el("button", "Editar"); ed.style.color = "var(--pri)"; ed.onclick = () => editarCompra(q);
      const ex = el("button", "Excluir"); ex.setAttribute("aria-label", "Excluir compra " + q.description); ex.onclick = () => excluirCompra(q);
      d.append(i, ed, ex); w.append(d);
    });
    box.append(w);
  });
}
async function pagarFatura(inv, card, total, mes) {
  if (!$("k-conta").value) return alert("Cadastre uma conta antes de pagar.");
  if (!confirm("Pagar a fatura " + mes + " do " + card.name + " (" + brl(total / 100) + ")?")) return;
  const cat = cats.find(c => c.name === "Outros" && c.category_type !== "income") || cats.find(c => c.category_type !== "income"), hoje = iso(new Date());
  let r = await sb.from("transactions").insert({ family_id: GFF.familia, created_by: GFF.userId, account_id: $("k-conta").value, category_id: cat ? cat.id : null, transaction_type: "expense", amount_cents: total, description: "Fatura " + card.name + " " + mes, payment_method: "other", transaction_date: hoje });
  if (r.error) { console.error(r.error); return alert("Não foi possível registrar: " + r.error.message); }
  r = await sb.from("invoice_payments").insert({ family_id: GFF.familia, invoice_id: inv.id, account_id: $("k-conta").value, amount_cents: total, payment_date: hoje, created_by: GFF.userId });
  if (r.error) { console.error(r.error); return alert("A despesa foi lançada, mas o pagamento da fatura falhou: " + r.error.message); }
  await sb.from("installments").update({ status: "paid" }).eq("invoice_id", inv.id).eq("status", "pending");
  await sb.from("invoices").update({ status: "paid" }).eq("id", inv.id);
  listarCartoes();
}
$("f-cartao").onsubmit = async e => {
  e.preventDefault();
  const r = await sb.from("credit_cards").insert({ family_id: GFF.familia, name: $("n-cnome").value.trim(), ...($("n-banco").value.trim() ? { issuer: $("n-banco").value.trim() } : {}), credit_limit_cents: Math.round(Number($("n-limite").value) * 100), closing_day: Number($("n-fecha").value), due_day: Number($("n-venc").value), active: true });
  if (r.error) { console.error(r.error); return msgx("m-cartao", "Não foi possível salvar: " + r.error.message); }
  msgx("m-cartao", "Cartão cadastrado.", true); e.target.reset(); listarCartoes();
};
$("f-compra").onsubmit = async e => {
  e.preventDefault(); const m = $("m-compra"), card = kc.find(x => x.id === $("k-cartao").value);
  if (!card) return msgx("m-compra", "Cadastre um cartão primeiro.");
  const n = Number($("k-parc").value), total = Math.round(Number($("k-valor").value) * 100);
  if (!Number.isInteger(n) || n < 1 || total < n) return msgx("m-compra", "Confira o valor e o número de parcelas.");
  const ini = fatIni(card, dt($("k-data").value)), base = Math.floor(total / n), resto = total - base * n;
  const refs = Array.from({ length: n }, (_, k) => new Date(ini.getFullYear(), ini.getMonth() + k, 1));
  const ex = ki.filter(x => x.credit_card_id === card.id), falta = refs.filter(r => !ex.some(x => x.reference_month === iso(r)));
  if (falta.length) {
    const ri = await sb.from("invoices").insert(falta.map(r => ({ family_id: GFF.familia, credit_card_id: card.id, reference_month: iso(r), total_amount_cents: 0, due_date: iso(fatVenc(card, r)), status: "open" }))).select("id,credit_card_id,reference_month,total_amount_cents,due_date,status");
    if (ri.error) { console.error(ri.error); return msgx("m-compra", "Não foi possível criar a fatura: " + ri.error.message); }
    ex.push(...ri.data);
  }
  const pu = await sb.from("card_purchases").insert({ family_id: GFF.familia, credit_card_id: card.id, category_id: $("k-cat").value, description: $("k-desc").value.trim(), total_amount_cents: total, purchase_date: $("k-data").value, installment_count: n, created_by: GFF.userId }).select("id").single();
  if (pu.error) { console.error(pu.error); return msgx("m-compra", "Não foi possível salvar a compra: " + pu.error.message); }
  const parcelas = refs.map((r, k) => { const inv = ex.find(x => x.reference_month === iso(r)); return { family_id: GFF.familia, card_purchase_id: pu.data.id, invoice_id: inv.id, installment_number: k + 1, amount_cents: base + (k < resto ? 1 : 0), due_date: iso(fatVenc(card, r)), status: "pending" }; });
  const pi = await sb.from("installments").insert(parcelas);
  if (pi.error) { console.error(pi.error); await sb.from("card_purchases").delete().eq("id", pu.data.id); return msgx("m-compra", "Não foi possível criar as parcelas: " + pi.error.message); }
  await Promise.all(refs.map((r, k) => { const inv = ex.find(x => x.reference_month === iso(r)); return sb.from("invoices").update({ total_amount_cents: Number(inv.total_amount_cents || 0) + parcelas[k].amount_cents }).eq("id", inv.id); }));
  msgx("m-compra", "Compra lançada em " + n + (n === 1 ? " parcela." : " parcelas."), true); $("k-desc").value = ""; $("k-valor").value = ""; $("k-parc").value = "1"; listarCartoes();
};

const r3 = x => Math.round(x * 1000) / 1000, num = s => Number(String(s).replace(",", "."));
let sl = [], si = [], inv = [];
async function listarCompras() {
  const f = GFF.familia, sv = $("s-lista").value;
  const [l, e] = await Promise.all([
    sb.from("shopping_lists").select("id,name,store_name").eq("family_id", f).eq("status", "open").order("created_at", { ascending: false }),
    sb.from("inventory_items").select("id,name,quantity,unit,minimum_quantity,ideal_quantity").eq("family_id", f).order("name")
  ]);
  if (l.error || e.error) { $("l-itens").replaceChildren(el("div", "Não foi possível carregar as compras.", "vazio")); return; }
  sl = l.data; inv = e.data;
  $("s-lista").innerHTML = ""; sl.forEach(x => { const o = el("option", x.name + (x.store_name ? " · " + x.store_name : "")); o.value = x.id; $("s-lista").append(o); });
  if (sv && sl.some(x => x.id === sv)) $("s-lista").value = sv;
  await listarItens(); listarEstoque();
}
async function listarItens() {
  const box = $("l-itens"); box.innerHTML = ""; const lid = $("s-lista").value;
  if (!lid) { si = []; $("s-total").textContent = ""; box.append(el("div", "Nenhuma lista aberta. Crie uma abaixo.", "vazio")); return; }
  const r = await sb.from("shopping_items").select("id,name,quantity,unit,estimated_price_cents,actual_price_cents,checked").eq("shopping_list_id", lid).order("created_at");
  if (r.error) { box.append(el("div", "Não foi possível carregar os itens.", "vazio")); return; }
  si = r.data;
  const est = si.reduce((s, x) => s + Number(x.estimated_price_cents || 0), 0), gasto = si.filter(x => x.checked).reduce((s, x) => s + Number(x.actual_price_cents || 0), 0);
  $("s-total").textContent = "Estimado " + brl(est / 100) + " · Gasto " + brl(gasto / 100) + " · " + si.filter(x => x.checked).length + "/" + si.length + " comprados";
  if (!si.length) box.append(el("div", "Lista vazia. Adicione itens abaixo.", "vazio"));
  [...si].sort((a, b) => a.checked - b.checked).forEach(x => {
    const d = el("div", null, "item" + (x.checked ? " paga" : "")), i = el("div"); i.style.flex = "1";
    i.append(el("b", x.name), el("div", r3(Number(x.quantity)) + " " + (x.unit || "un") + (x.checked ? " · pago " + brl(Number(x.actual_price_cents || 0) / 100) : x.estimated_price_cents ? " · est. " + brl(Number(x.estimated_price_cents) / 100) : ""), "mut"));
    const b = el("button", x.checked ? "Desfazer" : "Comprei"); b.style.color = "var(--pri)"; b.onclick = () => x.checked ? desfazer(x) : comprei(x);
    const rm = el("button", "Excluir"); rm.setAttribute("aria-label", "Excluir " + x.name); rm.onclick = async () => { await sb.from("shopping_items").delete().eq("id", x.id); await totais(); listarItens(); };
    d.append(i, b, rm); box.append(d);
  });
}
async function totais() {
  const lid = $("s-lista").value; if (!lid) return;
  const r = await sb.from("shopping_items").select("estimated_price_cents,actual_price_cents,checked").eq("shopping_list_id", lid);
  if (r.error) return;
  await sb.from("shopping_lists").update({ estimated_total_cents: r.data.reduce((s, x) => s + Number(x.estimated_price_cents || 0), 0), actual_total_cents: r.data.filter(x => x.checked).reduce((s, x) => s + Number(x.actual_price_cents || 0), 0) }).eq("id", lid);
}
async function comprei(x) {
  const p = prompt("Quanto pagou por este item? (R$, total)", x.estimated_price_cents ? (Number(x.estimated_price_cents) / 100).toFixed(2).replace(".", ",") : "");
  if (p === null) return; const v = Math.round(num(p) * 100);
  if (!isFinite(v) || v < 0) return alert("Valor inválido.");
  const r = await sb.from("shopping_items").update({ checked: true, actual_price_cents: v }).eq("id", x.id);
  if (r.error) { console.error(r.error); return alert("Não foi possível salvar: " + r.error.message); }
  const m = inv.find(y => y.name.trim().toLowerCase() === x.name.trim().toLowerCase());
  if (m && confirm("Somar " + r3(Number(x.quantity)) + " ao estoque de " + m.name + "?")) {
    await sb.from("inventory_items").update({ quantity: r3(Number(m.quantity) + Number(x.quantity)) }).eq("id", m.id);
    await sb.from("inventory_movements").insert({ family_id: GFF.familia, inventory_item_id: m.id, movement_type: "purchase", quantity: Number(x.quantity), notes: "Compra da lista", created_by: GFF.userId });
  }
  await totais(); listarCompras();
}
async function desfazer(x) { await sb.from("shopping_items").update({ checked: false, actual_price_cents: 0 }).eq("id", x.id); await totais(); listarItens(); }
$("s-lista").onchange = listarItens;
$("s-concluir").onclick = async () => { const id = $("s-lista").value; if (!id) return; if (confirm("Concluir esta lista? Ela sai das listas abertas.")) { await sb.from("shopping_lists").update({ status: "completed" }).eq("id", id); listarCompras(); } };
$("f-lista").onsubmit = async e => {
  e.preventDefault();
  const r = await sb.from("shopping_lists").insert({ family_id: GFF.familia, name: $("ln-nome").value.trim(), ...($("ln-loja").value.trim() ? { store_name: $("ln-loja").value.trim() } : {}), status: "open", created_by: GFF.userId }).select("id").single();
  if (r.error) { console.error(r.error); return msgx("m-lista", "Não foi possível salvar: " + r.error.message); }
  msgx("m-lista", "Lista criada.", true); e.target.reset(); await listarCompras(); $("s-lista").value = r.data.id; listarItens();
};
$("f-item").onsubmit = async e => {
  e.preventDefault(); const lid = $("s-lista").value; if (!lid) return msgx("m-item", "Crie uma lista primeiro.");
  const pr = $("i-preco").value;
  const r = await sb.from("shopping_items").insert({ family_id: GFF.familia, shopping_list_id: lid, name: $("i-nome").value.trim(), quantity: Number($("i-qtd").value), ...($("i-un").value.trim() ? { unit: $("i-un").value.trim() } : {}), ...(pr === "" ? {} : { estimated_price_cents: Math.round(Number(pr) * 100) }), checked: false });
  if (r.error) { console.error(r.error); return msgx("m-item", "Não foi possível salvar: " + r.error.message); }
  msgx("m-item", "Item adicionado.", true); $("i-nome").value = ""; $("i-qtd").value = "1"; $("i-preco").value = ""; await totais(); listarItens();
};
function listarEstoque() {
  const box = $("l-estoque"); box.innerHTML = "";
  if (!inv.length) { box.append(el("div", "Estoque vazio. Adicione o primeiro item abaixo.", "vazio")); return; }
  const baixo = x => Number(x.minimum_quantity) > 0 && Number(x.quantity) < Number(x.minimum_quantity);
  [...inv].sort((a, b) => baixo(b) - baixo(a)).forEach(x => {
    const d = el("div", null, "item" + (baixo(x) ? " venc" : "")), i = el("div"); i.style.flex = "1";
    i.append(el("b", x.name), el("div", r3(Number(x.quantity)) + " " + (x.unit || "un") + " · mín. " + r3(Number(x.minimum_quantity || 0)) + (baixo(x) ? " — estoque baixo" : ""), "mut"));
    const a = el("button", "+ Entrada"), s = el("button", "− Saída"); a.style.color = s.style.color = "var(--pri)"; a.onclick = () => mover(x, "in"); s.onclick = () => mover(x, "out");
    const rm = el("button", "Excluir"); rm.setAttribute("aria-label", "Excluir " + x.name);
    rm.onclick = async () => { if (!confirm("Excluir " + x.name + " do estoque?")) return; const r = await sb.from("inventory_items").delete().eq("id", x.id); if (r.error) alert("Não foi possível excluir: " + r.error.message); listarCompras(); };
    d.append(i, a, s, rm); box.append(d);
  });
}
async function mover(x, tipo) {
  const p = prompt((tipo === "in" ? "Quantidade que entrou" : "Quantidade consumida") + " (" + (x.unit || "un") + "):");
  if (p === null) return; const q = num(p); if (!(q > 0)) return alert("Quantidade inválida.");
  const nova = tipo === "in" ? r3(Number(x.quantity) + q) : Math.max(0, r3(Number(x.quantity) - q));
  const r = await sb.from("inventory_items").update({ quantity: nova }).eq("id", x.id);
  if (r.error) { console.error(r.error); return alert("Não foi possível salvar: " + r.error.message); }
  await sb.from("inventory_movements").insert({ family_id: GFF.familia, inventory_item_id: x.id, movement_type: tipo === "in" ? "addition" : "consumption", quantity: q, created_by: GFF.userId });
  listarCompras();
}
$("e-repor").onclick = async () => {
  const lid = $("s-lista").value; if (!lid) return alert("Crie uma lista de compras primeiro.");
  const baixos = inv.filter(x => Number(x.minimum_quantity) > 0 && Number(x.quantity) < Number(x.minimum_quantity));
  if (!baixos.length) return alert("Nenhum item abaixo do mínimo.");
  const ja = new Set(si.map(x => x.name.trim().toLowerCase()));
  const novos = baixos.filter(x => !ja.has(x.name.trim().toLowerCase())).map(x => ({ family_id: GFF.familia, shopping_list_id: lid, name: x.name, ...(x.unit ? { unit: x.unit } : {}), quantity: r3((Number(x.ideal_quantity) > Number(x.minimum_quantity) ? Number(x.ideal_quantity) : Number(x.minimum_quantity)) - Number(x.quantity)), checked: false }));
  if (!novos.length) return alert("Os itens baixos já estão na lista.");
  const r = await sb.from("shopping_items").insert(novos);
  if (r.error) { console.error(r.error); return alert("Não foi possível adicionar: " + r.error.message); }
  alert(novos.length + (novos.length === 1 ? " item adicionado" : " itens adicionados") + " à lista."); listarItens();
};
$("f-estq").onsubmit = async e => {
  e.preventDefault(); const id = $("en-ideal").value;
  const r = await sb.from("inventory_items").insert({ family_id: GFF.familia, name: $("en-nome").value.trim(), quantity: Number($("en-qtd").value), ...($("en-un").value.trim() ? { unit: $("en-un").value.trim() } : {}), minimum_quantity: Number($("en-min").value), ...(id === "" ? {} : { ideal_quantity: Number(id) }) });
  if (r.error) { console.error(r.error); return msgx("m-estq", "Não foi possível salvar: " + r.error.message); }
  msgx("m-estq", "Item adicionado ao estoque.", true); e.target.reset(); $("en-qtd").value = "0"; $("en-min").value = "1"; listarCompras();
};

async function listarMetas() {
  const box = $("l-metas"); box.innerHTML = "";
  const r = await sb.from("goals").select("id,name,target_amount_cents,current_amount_cents,target_date").eq("family_id", GFF.familia).eq("active", true).order("target_date");
  if (r.error) { console.error(r.error); box.append(el("div", "Não foi possível carregar as metas.", "vazio")); return; }
  if (!r.data.length) box.append(el("div", "Nenhuma meta ainda. Crie a primeira abaixo.", "vazio"));
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  r.data.forEach(g => {
    const alvo = Number(g.target_amount_cents), atual = Number(g.current_amount_cents || 0), p = alvo ? atual / alvo * 100 : 0, falta = Math.max(0, alvo - atual);
    const pz = g.target_date ? dt(g.target_date) : null, meses = pz ? entre(new Date(hoje.getFullYear(), hoje.getMonth(), 1), new Date(pz.getFullYear(), pz.getMonth(), 1)) : null;
    const info = p >= 100 ? "Meta atingida!" : !pz ? "" : pz < hoje ? "Prazo vencido" : "Guarde " + brl(falta / Math.max(1, meses) / 100) + " por mês até " + pz.toLocaleDateString("pt-BR");
    const d = el("div", null, "item" + (p >= 100 ? " paga" : "")), i = el("div"); i.style.flex = "1";
    i.append(el("b", g.name), el("div", brl(atual / 100) + " de " + brl(alvo / 100) + " · " + Math.round(p) + "%", "mut"));
    if (info) i.append(el("div", info, "mut"));
    const bar = el("div", null, "barra"), fl = el("div"); fl.style.width = Math.min(p, 100) + "%"; bar.append(fl); i.append(bar);
    const a = el("button", "+ Guardar"), s = el("button", "− Retirar"); a.style.color = s.style.color = "var(--pri)";
    const mexer = async sinal => {
      const v = prompt(sinal > 0 ? "Quanto guardou? (R$)" : "Quanto retirou? (R$)"); if (v === null) return;
      const c = Math.round(num(v) * 100); if (!(c > 0)) return alert("Valor inválido.");
      const nv = Math.max(0, atual + sinal * c), u = await sb.from("goals").update({ current_amount_cents: nv }).eq("id", g.id);
      if (u.error) { console.error(u.error); return alert("Não foi possível salvar: " + u.error.message); }
      listarMetas();
    };
    a.onclick = () => mexer(1); s.onclick = () => mexer(-1);
    const rm = el("button", "Remover"); rm.setAttribute("aria-label", "Remover meta " + g.name);
    rm.onclick = async () => { if (confirm("Remover a meta " + g.name + "?")) { await sb.from("goals").update({ active: false }).eq("id", g.id); listarMetas(); } };
    d.append(i, a, s, rm); box.append(d);
  });
}
$("f-meta").onsubmit = async e => {
  e.preventDefault();
  const r = await sb.from("goals").insert({ family_id: GFF.familia, name: $("g-nome").value.trim(), target_amount_cents: Math.round(Number($("g-alvo").value) * 100), current_amount_cents: Math.round(Number($("g-atual").value) * 100), target_date: $("g-prazo").value, active: true });
  if (r.error) { console.error(r.error); return msgx("m-meta", "Não foi possível salvar: " + r.error.message); }
  msgx("m-meta", "Meta criada.", true); e.target.reset(); $("g-atual").value = "0"; listarMetas();
};

let rmes = new Date(); rmes = new Date(rmes.getFullYear(), rmes.getMonth(), 1); let rtx = [];
$("r-ant").onclick = () => { rmes = new Date(rmes.getFullYear(), rmes.getMonth() - 1, 1); listarRel(); };
$("r-prox").onclick = () => { rmes = new Date(rmes.getFullYear(), rmes.getMonth() + 1, 1); listarRel(); };
async function listarRel() {
  await carregarBase();
  $("r-mes").textContent = rmes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const ini6 = new Date(rmes.getFullYear(), rmes.getMonth() - 5, 1), fim = new Date(rmes.getFullYear(), rmes.getMonth() + 1, 0);
  const r = await sb.from("transactions").select("transaction_date,transaction_type,amount_cents,category_id,account_id,description").eq("family_id", GFF.familia).gte("transaction_date", iso(ini6)).lte("transaction_date", iso(fim)).order("transaction_date").limit(5000);
  const res = $("r-res"), gr = $("r-graf"), cs = $("r-cats"); res.innerHTML = ""; gr.innerHTML = ""; cs.innerHTML = "";
  if (r.error) { res.append(el("div", "Não foi possível carregar o relatório.", "vazio")); return; }
  rtx = r.data; const chave = d => d.slice(0, 7), mk = iso(rmes).slice(0, 7), soma = {};
  rtx.forEach(t => { const k = chave(t.transaction_date), s = soma[k] || (soma[k] = { i: 0, e: 0 }), v = Number(t.amount_cents) / 100; if (t.transaction_type === "income") s.i += v; else if (t.transaction_type === "expense") s.e += v; });
  const cur = soma[mk] || { i: 0, e: 0 };
  [["Receitas", cur.i, "pos"], ["Despesas", cur.e, "neg"], ["Resultado do mês", cur.i - cur.e, cur.i - cur.e < 0 ? "neg" : "pos"]].forEach(([n, v, c]) => { const d = el("div", null, "item"); d.append(el("b", n), el("span", brl(v), "v " + c)); res.append(d); });
  const meses = Array.from({ length: 6 }, (_, k) => new Date(rmes.getFullYear(), rmes.getMonth() - 5 + k, 1)), max = Math.max(1, ...meses.map(m => { const s = soma[iso(m).slice(0, 7)] || { i: 0, e: 0 }; return Math.max(s.i, s.e); }));
  const g = el("div", null, "graf");
  meses.forEach(m => { const s = soma[iso(m).slice(0, 7)] || { i: 0, e: 0 }, c = el("div", null, "gc"), b = el("div", null, "gb"), a1 = el("i"), a2 = el("i", null, "d");
    a1.style.height = s.i / max * 100 + "%"; a2.style.height = s.e / max * 100 + "%"; a1.title = "Receitas " + brl(s.i); a2.title = "Despesas " + brl(s.e); b.append(a1, a2); c.append(b, el("span", m.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""))); g.append(c); });
  gr.append(g, el("div", "Verde: receitas · Vermelho: despesas", "mut"));
  const porCat = {}; rtx.filter(t => chave(t.transaction_date) === mk && t.transaction_type === "expense").forEach(t => { const k = t.category_id || "-"; porCat[k] = (porCat[k] || 0) + Number(t.amount_cents) / 100; });
  const lista = Object.entries(porCat).sort((x, y) => y[1] - x[1]);
  if (!lista.length) cs.append(el("div", "Nenhuma despesa neste mês.", "vazio"));
  lista.forEach(([id, v]) => { const c = cats.find(x => x.id === id), p = cur.e ? v / cur.e * 100 : 0, d = el("div", null, "item"), i = el("div"); i.style.flex = "1";
    i.append(el("b", c ? c.name : "Sem categoria"), el("div", brl(v) + " · " + Math.round(p) + "% das despesas", "mut")); const bar = el("div", null, "barra"), fl = el("div"); fl.style.width = p + "%"; bar.append(fl); i.append(bar); d.append(i); cs.append(d); });
}
$("r-csv").onclick = () => {
  const mk = iso(rmes).slice(0, 7), q = s => '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"', tp = { income: "Receita", expense: "Despesa", transfer: "Transferência" };
  const linhas = rtx.filter(t => t.transaction_date.slice(0, 7) === mk).map(t => [t.transaction_date.split("-").reverse().join("/"), tp[t.transaction_type] || t.transaction_type, q(t.description), q((cats.find(c => c.id === t.category_id) || {}).name), q((contas.find(c => c.id === t.account_id) || {}).name), (Number(t.amount_cents) / 100).toFixed(2).replace(".", ",")].join(";"));
  if (!linhas.length) return msgx("m-rel", "Não há lançamentos neste mês.");
  const blob = new Blob(["\uFEFF" + ["Data;Tipo;Descrição;Categoria;Conta;Valor (R$)", ...linhas].join("\r\n")], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "gff-" + mk + ".csv"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  msgx("m-rel", "Arquivo gerado: gff-" + mk + ".csv", true);
};

let lmes = new Date(); lmes = new Date(lmes.getFullYear(), lmes.getMonth(), 1); let etId = null, ecId = null;
$("l-ant").onclick = () => { lmes = new Date(lmes.getFullYear(), lmes.getMonth() - 1, 1); listarLanc(); };
$("l-prox").onclick = () => { lmes = new Date(lmes.getFullYear(), lmes.getMonth() + 1, 1); listarLanc(); };
function etCats(sel) {
  $("et-cat").innerHTML = ""; cats.filter(c => c.category_type === $("et-tipo").value || c.category_type === "both").forEach(c => { const o = el("option", c.name); o.value = c.id; $("et-cat").append(o); });
  if (sel) $("et-cat").value = sel;
}
$("et-tipo").onchange = () => etCats();
function editarLanc(t) {
  etId = t.id; $("et-tipo").value = t.transaction_type === "income" ? "income" : "expense"; $("et-valor").value = (Number(t.amount_cents) / 100).toFixed(2); $("et-desc").value = t.description;
  $("et-conta").innerHTML = ""; contas.forEach(c => { const o = el("option", c.name); o.value = c.id; $("et-conta").append(o); }); $("et-conta").value = t.account_id;
  etCats(t.category_id); $("et-data").value = t.transaction_date; msgx("m-et", ""); $("d-ed-t").showModal();
}
$("et-cancel").onclick = () => $("d-ed-t").close();
$("f-et").onsubmit = async e => {
  e.preventDefault();
  const r = await sb.from("transactions").update({ transaction_type: $("et-tipo").value, amount_cents: Math.round(Number($("et-valor").value) * 100), description: $("et-desc").value.trim(), account_id: $("et-conta").value, category_id: $("et-cat").value, transaction_date: $("et-data").value }).eq("id", etId);
  if (r.error) { console.error(r.error); return msgx("m-et", "Não foi possível salvar: " + r.error.message); }
  $("d-ed-t").close(); listarLanc();
};
function editarCompra(q) {
  ecId = q.id; $("ec-desc").value = q.description; $("ec-cat").innerHTML = "";
  cats.filter(c => c.category_type !== "income").forEach(c => { const o = el("option", c.name); o.value = c.id; $("ec-cat").append(o); });
  if (q.category_id) $("ec-cat").value = q.category_id; msgx("m-ec", ""); $("d-ed-c").showModal();
}
$("ec-cancel").onclick = () => $("d-ed-c").close();
$("f-ec").onsubmit = async e => {
  e.preventDefault();
  const r = await sb.from("card_purchases").update({ description: $("ec-desc").value.trim(), category_id: $("ec-cat").value }).eq("id", ecId);
  if (r.error) { console.error(r.error); return msgx("m-ec", "Não foi possível salvar: " + r.error.message); }
  $("d-ed-c").close(); listarCartoes();
};
async function excluirCompra(q) {
  const ins = kn.filter(x => x.card_purchase_id === q.id);
  if (ins.some(x => x.status === "paid")) return alert("Esta compra tem parcelas já pagas e não pode ser excluída.");
  if (!confirm("Excluir a compra " + q.description + " e todas as suas parcelas?")) return;
  let r = await sb.from("installments").delete().eq("card_purchase_id", q.id);
  if (r.error) { console.error(r.error); return alert("Não foi possível excluir as parcelas: " + r.error.message); }
  r = await sb.from("card_purchases").delete().eq("id", q.id);
  if (r.error) { console.error(r.error); return alert("Não foi possível excluir a compra: " + r.error.message); }
  await Promise.all([...new Set(ins.map(x => x.invoice_id))].map(id => sb.from("invoices").update({ total_amount_cents: kn.filter(x => x.invoice_id === id && x.card_purchase_id !== q.id).reduce((s, x) => s + Number(x.amount_cents), 0) }).eq("id", id)));
  listarCartoes();
}
async function listarFamilia() {
  const box = $("l-fam"); box.innerHTML = ""; const dono = GFF.papel === "owner"; $("fam-conv").hidden = !dono;
  const m = await sb.rpc("gff_list_members");
  if (m.error) { console.error(m.error); box.append(el("div", "Não foi possível carregar os membros. Rode o SQL de supabase/002_familia.sql no Supabase.", "vazio")); return; }
  m.data.forEach(x => {
    const d = el("div", null, "item"), i = el("div"); i.style.flex = "1";
    i.append(el("b", x.email || "Sem e-mail"), el("div", (x.role === "owner" ? "Proprietário" : "Membro") + (x.user_id === GFF.userId ? " · você" : ""), "mut")); d.append(i);
    if (dono && x.role !== "owner") {
      const rm = el("button", "Remover"); rm.setAttribute("aria-label", "Remover " + x.email);
      rm.onclick = async () => { if (!confirm("Remover " + x.email + " da família? A pessoa perde o acesso aos dados.")) return; const r = await sb.rpc("gff_remove_member", { p_id: x.id }); if (r.error) alert(r.error.message); listarFamilia(); };
      d.append(rm);
    }
    box.append(d);
  });
  if (!dono) return;
  const cv = $("l-conv"); cv.innerHTML = ""; const c = await sb.rpc("gff_list_invites");
  if (c.error) { cv.append(el("div", "Não foi possível carregar os convites.", "vazio")); return; }
  if (!c.data.length) cv.append(el("div", "Nenhum convite pendente.", "vazio"));
  c.data.forEach(x => {
    const d = el("div", null, "item"), i = el("div"); i.style.flex = "1"; i.append(el("b", x.email), el("div", "Aguardando a pessoa criar a conta", "mut"));
    const cb = el("button", "Cancelar"); cb.onclick = async () => { const r = await sb.rpc("gff_cancel_invite", { p_id: x.id }); if (r.error) alert(r.error.message); listarFamilia(); };
    d.append(i, cb); cv.append(d);
  });
}
$("f-conv").onsubmit = async e => {
  e.preventDefault(); const r = await sb.rpc("gff_invite", { p_email: $("v-email").value });
  if (r.error) return msgx("m-conv", r.error.message);
  msgx("m-conv", r.data === "added" ? "Essa pessoa já tinha conta e foi adicionada à família." : "Convite criado. Peça para a pessoa tocar em Criar conta e usar este e-mail.", true); e.target.reset(); listarFamilia();
};

const isNet = er => /fetch|network|failed|offline/i.test((er && er.message) || "");
const idb = () => new Promise((ok, no) => { const r = indexedDB.open("gff", 1); r.onupgradeneeded = () => r.result.createObjectStore("fila", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function filaOp(modo, fn) { const db = await idb(); return new Promise((ok, no) => { const tx = db.transaction("fila", modo), rq = fn(tx.objectStore("fila")); tx.oncomplete = () => ok(rq && rq.result); tx.onerror = () => no(tx.error); }); }
const filaAdd = it => filaOp("readwrite", s => s.put(it)), filaAll = () => filaOp("readonly", s => s.getAll()), filaDel = id => filaOp("readwrite", s => s.delete(id));
async function faixa(msg) {
  const n = (await filaAll().catch(() => [])).filter(x => x.payload.family_id === GFF.familia).length;
  const t = [navigator.onLine ? "" : "Sem internet", n ? n + (n === 1 ? " lançamento pendente de envio" : " lançamentos pendentes de envio") : "", msg || ""].filter(Boolean).join(" · ");
  $("faixa").textContent = t; $("faixa").hidden = !t;
}
let sincronizando = false;
async function sincronizar() {
  if (sincronizando || !navigator.onLine || !GFF.familia) return; sincronizando = true;
  try {
    const itens = (await filaAll().catch(() => [])).filter(x => x.payload.family_id === GFF.familia); let ok = 0;
    for (const it of itens) {
      const r = await sb.from("transactions").insert(it.payload);
      if (!r.error || r.error.code === "23505") { await filaDel(it.id); ok++; }
      else if (isNet(r.error)) break;
      else { console.error(r.error); await filaAdd({ ...it, erro: r.error.message }); }
    }
    await faixa(ok ? ok + (ok === 1 ? " lançamento enviado" : " lançamentos enviados") : "");
    if (ok) { setTimeout(() => faixa(), 5000); const m = document.querySelector("nav button[aria-current=true]"); if (m) m.click(); }
  } finally { sincronizando = false; }
}
addEventListener("offline", () => faixa());
addEventListener("online", () => { faixa(); sincronizar(); });

let pgm = new Date(); pgm = new Date(pgm.getFullYear(), pgm.getMonth(), 1); let pgs = [], pgEdit = null;
$("pg-ant").onclick = () => { pgm = new Date(pgm.getFullYear(), pgm.getMonth() - 1, 1); listarPlano(); };
$("pg-prox").onclick = () => { pgm = new Date(pgm.getFullYear(), pgm.getMonth() + 1, 1); listarPlano(); };
function checksCats(sel) {
  const box = $("pg-cats"); box.innerHTML = "";
  cats.filter(c => c.category_type !== "income").forEach(c => { const l = el("label"), i = document.createElement("input"); i.type = "checkbox"; i.value = c.id; i.checked = sel.includes(c.id); l.append(i, el("span", c.name)); box.append(l); });
}
function limparGrupo() { pgEdit = null; $("f-grupo").reset(); $("pg-titulo").textContent = "Novo grupo"; $("pg-cancel").hidden = true; checksCats([]); }
$("pg-cancel").onclick = limparGrupo;
async function listarPlano() {
  await carregarBase(); const dono = GFF.papel === "owner"; $("pg-admin").hidden = !dono;
  $("pg-mes").textContent = pgm.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const ini = iso(pgm), fim = iso(new Date(pgm.getFullYear(), pgm.getMonth() + 1, 0));
  const [g, t] = await Promise.all([
    sb.from("plan_groups").select("id,name,percent,category_ids,sort_order").eq("family_id", GFF.familia).order("sort_order").order("created_at"),
    sb.from("transactions").select("transaction_type,amount_cents,category_id").eq("family_id", GFF.familia).gte("transaction_date", ini).lte("transaction_date", fim).limit(5000)
  ]);
  const box = $("l-plano"), res = $("pg-res"); box.innerHTML = ""; res.innerHTML = ""; $("pg-aviso").textContent = "";
  if (g.error || t.error) { box.append(el("div", "Não foi possível carregar o plano. Se o erro persistir, rode o SQL de supabase/003_plano.sql.", "vazio")); return; }
  pgs = g.data; let renda = 0; const porCat = {};
  t.data.forEach(x => { const v = Number(x.amount_cents) / 100; if (x.transaction_type === "income") renda += v; else if (x.transaction_type === "expense") porCat[x.category_id] = (porCat[x.category_id] || 0) + v; });
  const r = el("div", null, "item"); r.append(el("div", "Renda do mês (soma das receitas)"), el("span", brl(renda), "v pos")); res.append(r);
  const soma = pgs.reduce((s, x) => s + Number(x.percent), 0), usadas = new Set();
  if (pgs.length && Math.abs(soma - 100) > 0.001) $("pg-aviso").textContent = "As porcentagens somam " + soma.toFixed(2).replace(".", ",").replace(",00", "") + "% (o ideal é 100%).";
  if (!pgs.length) box.append(el("div", dono ? "Nenhum grupo ainda. Aplique o modelo 50/30/20 ou crie o primeiro abaixo." : "O proprietário ainda não definiu o plano.", "vazio"));
  pgs.forEach(x => {
    (x.category_ids || []).forEach(id => usadas.add(id));
    const alvo = renda * Number(x.percent) / 100, gasto = (x.category_ids || []).reduce((s, id) => s + (porCat[id] || 0), 0), p = alvo ? gasto / alvo * 100 : (gasto ? 100 : 0);
    const d = el("div", null, "item orc " + (p >= 100 ? "estourou" : p >= 80 ? "aviso" : "")), i = el("div"); i.style.flex = "1";
    i.append(el("b", x.name + " · " + Number(x.percent).toString().replace(".", ",") + "%"), el("div", brl(gasto) + " de " + brl(alvo) + " · " + Math.round(p) + "%" + (p >= 100 ? " — limite estourado" : p >= 80 ? " — atenção" : ""), "mut"));
    const nomes = (x.category_ids || []).map(id => (cats.find(c => c.id === id) || {}).name).filter(Boolean);
    i.append(el("div", nomes.length ? nomes.join(", ") : "Sem categorias neste grupo", "mut"));
    const bar = el("div", null, "barra"), fl = el("div"); fl.style.width = Math.min(p, 100) + "%"; bar.append(fl); i.append(bar); d.append(i);
    if (dono) {
      const ed = el("button", "Editar"); ed.style.color = "var(--pri)"; ed.onclick = () => { pgEdit = x.id; $("pg-nome").value = x.name; $("pg-pct").value = x.percent; $("pg-titulo").textContent = "Editar grupo"; $("pg-cancel").hidden = false; checksCats(x.category_ids || []); msgx("m-grupo", ""); $("f-grupo").scrollIntoView({ behavior: "smooth" }); };
      const rm = el("button", "Excluir"); rm.setAttribute("aria-label", "Excluir grupo " + x.name); rm.onclick = async () => { if (confirm("Excluir o grupo " + x.name + "?")) { await sb.from("plan_groups").delete().eq("id", x.id); listarPlano(); } };
      d.append(ed, rm);
    }
    box.append(d);
  });
  const fora = Object.entries(porCat).filter(([id]) => !usadas.has(id)).reduce((s, [, v]) => s + v, 0);
  if (pgs.length && fora > 0) { const f = el("div", null, "item"); f.append(el("div", "Despesas fora do plano (categorias sem grupo)"), el("span", brl(fora), "v neg")); box.append(f); }
  if (dono && !pgEdit) checksCats([]);
}
$("f-grupo").onsubmit = async e => {
  e.preventDefault();
  const ids = [...document.querySelectorAll("#pg-cats input:checked")].map(x => x.value), body = { name: $("pg-nome").value.trim(), percent: Number($("pg-pct").value), category_ids: ids };
  const r = pgEdit ? await sb.from("plan_groups").update(body).eq("id", pgEdit) : await sb.from("plan_groups").insert({ ...body, family_id: GFF.familia, sort_order: pgs.length });
  if (r.error) { console.error(r.error); return msgx("m-grupo", "Não foi possível salvar: " + r.error.message); }
  await Promise.all(pgs.filter(x => x.id !== pgEdit && (x.category_ids || []).some(id => ids.includes(id))).map(x => sb.from("plan_groups").update({ category_ids: x.category_ids.filter(id => !ids.includes(id)) }).eq("id", x.id)));
  limparGrupo(); msgx("m-grupo", "Grupo salvo.", true); listarPlano();
};
$("pg-modelo").onclick = async () => {
  if (pgs.length && !confirm("Substituir os grupos atuais pelo modelo 50/30/20?")) return;
  const ids = nomes => cats.filter(c => c.category_type !== "income" && nomes.includes(c.name)).map(c => c.id);
  let r = await sb.from("plan_groups").delete().eq("family_id", GFF.familia);
  if (r.error) { console.error(r.error); return alert("Não foi possível aplicar: " + r.error.message); }
  r = await sb.from("plan_groups").insert([
    { family_id: GFF.familia, name: "Necessidades", percent: 50, sort_order: 0, category_ids: ids(["Moradia", "Mercado", "Transporte", "Saúde", "Educação", "Contas"]) },
    { family_id: GFF.familia, name: "Desejos", percent: 30, sort_order: 1, category_ids: ids(["Lazer", "Outros"]) },
    { family_id: GFF.familia, name: "Poupança e metas", percent: 20, sort_order: 2, category_ids: [] }]);
  if (r.error) { console.error(r.error); return alert("Não foi possível aplicar: " + r.error.message); }
  limparGrupo(); listarPlano();
};
window.onEntrar = () => { listarContas(); faixa(); sincronizar(); };
