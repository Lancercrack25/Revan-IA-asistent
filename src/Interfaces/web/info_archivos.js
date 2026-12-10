const $ = id => document.getElementById(id);
let elegido = null;

function elegir(f) {
  if (!f) return;
  elegido = f;
  $('nombre').textContent = `${f.name} (${(f.size / 1024).toFixed(0)} KB)`;
  $('boton').disabled = false;
}

function etapa(id, clase, texto) {
  $(id).className = clase;
  $(id).querySelector('em').textContent = texto;
}

function mostrar(texto, mal) {
  $('salida').className = mal ? 'mal' : '';
  $('salida').textContent = texto;
}

// Las etapas se marcan según lo que de verdad contesta el servidor
function pintarEtapas(texto, ok) {
  if (!ok) return ['e-det', 'e-vir', 'e-ana'].forEach(id => etapa(id, 'mal', 'error'));
  const defender = (texto.match(/Defender: (limpio|infectado|no verificado)/) || [])[1];
  const bloqueado = /bloque/i.test(texto.slice(0, 40));
  etapa('e-det', bloqueado ? 'mal' : 'ok', bloqueado ? 'sospechoso' : 'revisado');
  const clase = { limpio: 'ok', infectado: 'mal' }[defender] || 'duda';
  etapa('e-vir', clase, defender || 'sin dato');
  const fallo = /No pude|No puedo|No encontré/.test(texto);
  etapa('e-ana', bloqueado ? 'mal' : fallo ? 'duda' : 'ok', bloqueado ? 'cancelado' : fallo ? 'incompleto' : 'listo');
}

function guardarEnHistorial(nombre, texto, mal) {
  const li = document.createElement('li');
  li.textContent = nombre;
  li.className = mal ? 'mal' : '';
  li.onclick = () => { mostrar(texto, mal); pintarEtapas(texto, true); };
  $('historial').prepend(li);
}

$('archivo').onchange = e => elegir(e.target.files[0]);
addEventListener('dragover', e => { e.preventDefault(); $('zona').classList.add('encima'); });
addEventListener('dragleave', () => $('zona').classList.remove('encima'));
addEventListener('drop', e => {
  e.preventDefault();
  $('zona').classList.remove('encima');
  elegir(e.dataTransfer.files[0]);
});
document.querySelectorAll('.chips button').forEach(b => b.onclick = () => $('pregunta').value = b.dataset.q);
$('copiar').onclick = () => navigator.clipboard.writeText($('salida').textContent);

$('boton').onclick = async () => {
  const archivo = elegido;
  $('boton').disabled = true;
  ['e-det', 'e-vir', 'e-ana'].forEach(id => etapa(id, 'activa', 'procesando'));
  mostrar('Revisando y analizando...');
  try {
    const q = new URLSearchParams({ nombre: archivo.name, pregunta: $('pregunta').value });
    const r = await fetch('/api/archivos?' + q, { method: 'POST', headers: { 'X-Revan': '1' }, body: archivo });
    const d = await r.json();
    const texto = d.respuesta || d.detail || 'Respuesta vacía.';
    const mal = !r.ok || /bloque/i.test(texto.slice(0, 40));
    mostrar(texto, mal);
    pintarEtapas(texto, r.ok);
    guardarEnHistorial(archivo.name, texto, mal);
  } catch (e) {
    mostrar('No se pudo conectar con REVAN.', true);
    pintarEtapas('', false);
  }
  $('boton').disabled = false;
};
