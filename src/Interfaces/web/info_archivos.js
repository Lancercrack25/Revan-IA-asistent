const $ = id => document.getElementById(id);
let elegido = null;
function elegir(f) {
  if (!f) return;
  elegido = f;
  $('nombre').textContent = f.name + ' (' + (f.size / 1024).toFixed(0) + ' KB)';
  $('boton').disabled = false;
}
function mostrar(texto, mal) {
  $('salida').hidden = false;
  $('salida').className = mal ? 'mal' : '';
  $('salida').textContent = texto;
}
$('archivo').onchange = e => elegir(e.target.files[0]);
addEventListener('dragover', e => { e.preventDefault(); $('zona').classList.add('encima'); });
addEventListener('dragleave', () => $('zona').classList.remove('encima'));
addEventListener('drop', e => {
  e.preventDefault();
  $('zona').classList.remove('encima');
  elegir(e.dataTransfer.files[0]);
});
$('boton').onclick = async () => {
  $('boton').disabled = true;
  mostrar('Revisando virus y analizando...');
  try {
    const q = new URLSearchParams({nombre: elegido.name, pregunta: $('pregunta').value});
    const r = await fetch('/api/archivos?' + q, {method: 'POST', headers: {'X-Revan': '1'}, body: elegido});
    const d = await r.json();
    const texto = d.respuesta || d.detail || 'Respuesta vacía.';
    mostrar(texto, !r.ok || /bloque/i.test(texto.slice(0, 40)));
  } catch (e) { mostrar('No se pudo conectar con REVAN.', true); }
  $('boton').disabled = false;
};