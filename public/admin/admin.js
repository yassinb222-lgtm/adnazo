function token() {
  return document.getElementById("token").value.trim();
}

async function apiGet(path) {
  const res = await fetch(path, { headers: { Authorization: "Bearer " + token() } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || ("HTTP " + res.status));
  return data;
}

function badge(status) {
  const s = String(status || "missing").toLowerCase();
  return '<span class="badge ' + s + '">' + s + "</span>";
}

function kvGrid(obj, target) {
  const el = document.getElementById(target);
  el.innerHTML = Object.entries(obj || {}).map(([k, v]) => {
    const val = v && typeof v === "object" ? JSON.stringify(v) : String(v);
    return '<div class="card"><h3>' + k + '</h3><div class="val">' + val + "</div></div>";
  }).join("");
}

function rows(items, cols) {
  return items.map((item) => "<tr>" + cols.map((c) => "<td>" + c(item) + "</td>").join("") + "</tr>").join("");
}

window.AdnazoAdmin = { token, apiGet, badge, kvGrid, rows };
