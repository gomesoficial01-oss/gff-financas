const brl = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const TIPOS = { cash: "Carteira", checking: "Conta corrente", savings: "Poupança", digital: "Conta digital", investment: "Investimento", other: "Outra" };
const PADRAO = [["Moradia","expense"],["Mercado","expense"],["Transporte","expense"],["Saúde","expense"],["Educação","expense"],["Lazer","expense"],["Contas","expense"],["Outros","expense"],["Salário","income"],["Extras","income"],["Outras receitas","income"]];
let contas = [], cats = [];
const msgx = (id, t, ok) => { $(id).textContent = t; $(id).className = "msg " + (ok ? "ok" : "erro"); };
const el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };

document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button").forEach(x => x.removeAttribute("aria-current")); b.setAttribute("aria-current", "true");
  ["contas", "lanc", "orc", "pagar"].forEach(m => $("mod-" + m).hidden = b.dataset.mod !== m);
  ({ contas: listarContas, lanc: listarLanc, orc: listarOrc, pagar: listarPagar })[b.dataset.mod]();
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
  return !a.error;
}
async function movimentos() {
  const { data } = await sb.from("transactions").select("account_id,transaction_type,amount_cents").eq("family_id", GFF.familia);
  const s = {}; (data || []).forEach(t => { s[t.account_id] = (s[t.account_id] || 0) + (t.transaction_type === "income" ? 1 : t.transaction_type === "expense" ? -1 : 0) * Number(t.amount_cents); });
  return s;
}
async function listarContas() {
  const ok = await carregarBase(); const box = $("lista"); box.innerHTML = "";
  if (!ok) { box.append(el("div", "Não foi possível carregar as contas.", "vazio")); return; }
  const mov = await movimentos(); let total = 0;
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
  const ini = new Date().toLocaleDateString("sv-SE").slice(0, 8) + "01";
  const { data, error } = await sb.from("transactions").select("id,account_id,category_id,transaction_type,amount_cents,description,transaction_date").eq("family_id", GFF.familia).gte("transaction_date", ini).order("transaction_date", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  const box = $("l-lanc"); box.innerHTML = "";
  if (error) { box.append(el("div", "Não foi possível carregar os lançamentos.", "vazio")); return; }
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
    d.append(i, r, x); box.append(d);
  });
  $("r-rec").textContent = brl(rec); $("r-des").textContent = brl(des);
}
$("f-lanc").onsubmit = async e => {
  e.preventDefault();
  if (!$("x-conta").value || !$("x-cat").value) return msgx("m-lanc", "Cadastre uma conta antes de lançar.");
  const { error } = await sb.from("transactions").insert({ family_id: GFF.familia, created_by: GFF.userId, account_id: $("x-conta").value, category_id: $("x-cat").value, transaction_type: $("x-tipo").value, amount_cents: Math.round(Number($("x-valor").value) * 100), description: $("x-desc").value.trim(), payment_method: "other", transaction_date: $("x-data").value });
  if (error) { console.error(error); return msgx("m-lanc", "Não foi possível salvar: " + error.message); }
  msgx("m-lanc", "Lançamento salvo.", true); $("x-valor").value = ""; $("x-desc").value = ""; listarLanc();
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
window.onEntrar = listarContas;
