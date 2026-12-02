import { App, roleLabels } from '/app.js';
import { getProductionRanking } from '/production-ranking.js';
import { renderMonthlyBudgets } from '/monthly-budgets.js';
const message = document.getElementById('usersMessage');
function selectAdminSection() {
 const cadastros = location.hash === '#cadastros';
 document.getElementById('panelProducao').hidden = cadastros;
 document.getElementById('panelCadastros').hidden = !cadastros;
 for (const link of document.querySelectorAll('[data-admin-view]')) {
  if (link.dataset.adminView === (cadastros ? 'cadastros' : 'producao')) link.setAttribute('aria-current', 'page');
  else link.removeAttribute('aria-current');
 }
}
selectAdminSection();
window.addEventListener('hashchange', selectAdminSection);
const action = async (user, change) => { try { await App.api('/api/users/' + encodeURIComponent(user.id), { method: 'PATCH', body: JSON.stringify(change) }); await load(); message.className = 'message success'; message.textContent = 'Usuário atualizado.'; } catch(e) { message.className = 'message error'; message.textContent = e.message; } };
function resetPassword(user) {
 const dialog = document.createElement('dialog');
 dialog.innerHTML = '<form><h2>Redefinir senha</h2><p></p><label>Nova senha<input name="password" type="password" autocomplete="new-password" maxlength="8" required></label><p class="muted">As sessões atuais dessa conta serão encerradas.</p><div class="message error" role="status"></div><div class="dialog-actions"><button type="button" class="secondary">Cancelar</button><button type="submit">Redefinir</button></div></form>';
 dialog.querySelector('p').textContent = user.name;
 dialog.querySelector('[type=button]').onclick = () => dialog.close(); dialog.onclose = () => dialog.remove();
 dialog.querySelector('form').onsubmit = async e => { e.preventDefault(); const btn = dialog.querySelector('[type=submit]'); btn.disabled = true; try { await App.api('/api/users/' + encodeURIComponent(user.id), { method: 'PATCH', body: JSON.stringify({ password: new FormData(e.target).get('password') }) }); dialog.close(); message.textContent = 'Senha redefinida.'; } catch(error) { dialog.querySelector('.message').textContent = error.message; } finally { btn.disabled = false; } };
 document.body.append(dialog); dialog.showModal();
}
function editTechnicianLogin(user) {
 const dialog = document.createElement('dialog');
 dialog.setAttribute('aria-labelledby', 'editTechnicianLoginTitle');
 dialog.innerHTML = '<form><h2 id="editTechnicianLoginTitle">Editar login do técnico</h2><label>Novo login<input name="username" autocomplete="off" autocapitalize="none" spellcheck="false" minlength="3" maxlength="80" required autofocus></label><div class="message error" role="alert"></div><div class="dialog-actions"><button type="button" class="secondary">Cancelar</button><button type="submit">Salvar login</button></div></form>';
 const form = dialog.querySelector('form');
 const input = form.elements.username;
 const cancel = form.querySelector('[type=button]');
 const save = form.querySelector('[type=submit]');
 const errorMessage = dialog.querySelector('.message');
 input.value = user.username;
 cancel.onclick = () => dialog.close();
 dialog.onclose = () => dialog.remove();
 dialog.oncancel = event => { if (save.disabled) event.preventDefault(); };
 form.onsubmit = async event => {
  event.preventDefault();
  const username = input.value.trim().toLowerCase();
  if (username === user.username) { dialog.close(); return; }
  errorMessage.textContent = '';
  save.disabled = cancel.disabled = true;
  try {
   await App.api('/api/users/' + encodeURIComponent(user.id) + '/login', { method: 'PATCH', body: JSON.stringify({ username }) });
  } catch (error) {
   errorMessage.textContent = error.message;
   save.disabled = cancel.disabled = false;
   return;
  }
  dialog.close();
  await refreshAfterAccountChange(`Login do técnico atualizado para ${username}.`);
 };
 document.body.append(dialog);
 dialog.showModal();
 input.select();
}
async function refreshAfterAccountChange(success) {
 message.className = 'message success';
 message.textContent = success;
 try { await load(); }
 catch { App.status('Não foi possível atualizar a lista. Recarregue a página.', true); }
}
async function deleteUser(user, button) {
 const technician = user.role === 'user';
 const account = technician ? 'técnico' : 'usuário';
 if (!confirm(`Excluir ${account} ${user.name}? O acesso e os dados de produção e O.S. recusadas desta conta serão removidos. Um backup será feito antes da exclusão.`)) return;
 button.disabled = true;
 try {
  await App.api('/api/users/' + encodeURIComponent(user.id), { method: 'DELETE' });
  await refreshAfterAccountChange(technician ? `Técnico ${user.name} excluído.` : `Usuário ${user.name} excluído.`);
 } catch(error) { message.className = 'message error'; message.textContent = error.message; }
 finally { button.disabled = false; }
}
function renderProductionRanking(users) {
 const { rows, total, leaders } = getProductionRanking(users);
 const number = new Intl.NumberFormat('pt-BR');
 const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
 const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
 const summary = document.getElementById('productionRankingSummary');
 summary.textContent = !rows.length ? 'Nenhum técnico de produção cadastrado.' : !total ? 'Ainda não há valor de produção registrado pelos técnicos.' : leaders.length === 1 ? `Maior valor de produção: ${leaders[0].name}, com ${currency.format(leaders[0].totalValue)}.` : `Empate no maior valor de produção: ${leaders.map(user => user.name).join(', ')}, com ${currency.format(leaders[0].totalValue)} cada.`;
 const body = document.getElementById('productionRankingBody'); body.replaceChildren();
 for (const user of rows) {
  const row = document.createElement('tr');
  for (const value of [total ? `${user.position}º` : '—', `${user.name} (${user.username})${user.active ? '' : ' · Inativo'}`, currency.format(user.totalValue), number.format(user.total), `${percent.format(user.share)}%`]) {
   const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
  }
  body.append(row);
 }
 document.getElementById('productionRankingTable').hidden = !rows.length;
}
async function load() {
 const { users, monthlyBudgets } = await App.api('/api/users?monthlyBudgets=1');
 renderMonthlyBudgets(monthlyBudgets);
 renderProductionRanking(users);
 document.getElementById('userCount').textContent = users.filter(user => user.role === 'user').length;
 document.getElementById('totalCount').textContent = users.reduce((s, u) => s + u.total, 0);
 const body = document.getElementById('usersBody'); body.replaceChildren();
 for (const u of users) {
  const row = document.createElement('tr');
  const account = u.name === u.username ? u.username : `${u.name} (${u.username})`;
  for (const value of [account, roleLabels[u.role], u.active ? 'Ativo' : 'Inativo', u.total, u.refusedTotal]) { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); }
  const actions = document.createElement('td');
  const box = document.createElement('div');
  box.id = `user-actions-${u.id}`;
  box.className = 'user-actions-menu';
  box.setAttribute('popover', 'auto');
  box.addEventListener('click', event => {
   if (event.target.closest('a, button')) box.hidePopover();
  }, { capture: true });
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'secondary user-actions-trigger';
  trigger.textContent = '⋯';
  trigger.setAttribute('aria-label', `Ações de ${account}`);
  trigger.setAttribute('popovertarget', box.id);
  if (u.role !== 'refused') {
   const report = document.createElement('a'); report.className = 'button secondary'; report.textContent = 'Ver produção'; report.href = '/relatorio-producao.html?userId=' + encodeURIComponent(u.id); box.append(report);
  }
  const reset = document.createElement('button'); reset.className = 'secondary'; reset.textContent = 'Redefinir senha'; reset.onclick = () => resetPassword(u); box.append(reset);
  if (App.user?.role === 'admin' && u.role === 'user') {
   const editLogin = document.createElement('button'); editLogin.className = 'secondary'; editLogin.textContent = 'Editar login'; editLogin.onclick = () => editTechnicianLogin(u); box.append(editLogin);
  }
  if (u.id !== App.user.id) {
   const remove = document.createElement('button'); remove.className = 'secondary'; remove.textContent = u.role === 'user' ? 'Excluir técnico' : 'Excluir usuário'; remove.onclick = () => deleteUser(u, remove); box.append(remove);
   const roleActions = { user: 'Tornar técnico', admin: 'Tornar administrador', refused: 'Permitir cadastro de recusadas' };
   for (const [role, label] of Object.entries(roleActions)) {
    if (role === u.role) continue;
    const button = document.createElement('button'); button.className = 'secondary'; button.textContent = label;
    button.onclick = () => { if (confirm(`Alterar o perfil de ${u.name} para ${roleLabels[role]}?`)) action(u, { role }); };
    box.append(button);
   }
   const toggle = document.createElement('button'); toggle.className = 'secondary'; toggle.textContent = u.active ? 'Desativar' : 'Reativar'; toggle.onclick = () => { if (confirm(`${u.active ? 'Desativar' : 'Reativar'} o acesso de ${u.name}? Os dados serão preservados.`)) action(u, { active: !u.active }); }; box.append(toggle);
  }
  actions.append(trigger, box); row.append(actions); body.append(row);
 }
}
try {
 await App.ready(); if (App.user.role !== 'admin') location.replace('/painel.html');
 else { selectAdminSection(); document.getElementById('adminContent').hidden = false; await load(); }
} catch(e) {
 App.status(e.message, true);
 document.getElementById('monthlyBudgetsStatus').textContent = 'Não foi possível carregar os orçamentos.';
}
const createUser = document.getElementById('createUser');
const createNameField = document.getElementById('createNameField');
function updateCreateNameField() {
 const isTechnician = createUser.elements.role.value === 'user';
 createNameField.hidden = isTechnician;
 createUser.elements.name.disabled = isTechnician;
}
createUser.elements.role.addEventListener('change', updateCreateNameField);
updateCreateNameField();
createUser.onsubmit = async event => {
 event.preventDefault();
 const button = createUser.querySelector('[type=submit]');
 const status = document.getElementById('createMessage');
 const details = Object.fromEntries(new FormData(createUser));
 button.disabled = true;
 status.textContent = '';
 try {
  const { user } = await App.api('/api/users', { method: 'POST', body: JSON.stringify(details) });
  createUser.reset();
  updateCreateNameField();
  status.className = 'message success';
  status.textContent = `${user.name} cadastrado com o perfil ${roleLabels[user.role]}.`;
  await load();
 } catch (error) {
  status.className = 'message error';
  status.textContent = error.message;
 } finally { button.disabled = false; }
};
document.getElementById('refreshProductionRanking').onclick = async event => {
 const button = event.currentTarget; button.disabled = true;
 try { await load(); message.textContent = ''; }
 catch(error) { App.status(error.message, true); }
 finally { button.disabled = false; }
};
