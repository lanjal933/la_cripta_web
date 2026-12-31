// Cambia el tono en vivo con un solo lector sobre una línea de retardo. El lector va más rápido o
// más lento que la voz; cuando se aleja demasiado salta al punto donde la onda mejor coincide y
// funde apenas unos milisegundos. Mezclar dos lectores todo el tiempo sonaba a voz duplicada.
class CambioDeTono extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'semitonos', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.buffer = new Float32Array(16384);
    this.escribir = 0;
    this.fundido = Math.round(sampleRate * 0.006);
    this.saltoMin = Math.round(sampleRate * 0.0025);
    this.saltoMax = Math.round(sampleRate * 0.016); // alcanza para un ciclo de una voz grave (62 Hz)
    this.retardo = this.fundido + 32;
    this.viejo = 0;
    this.resta = 0; // muestras que faltan del fundido en curso
  }

  leer(retardo) {
    const n = this.buffer.length;
    const pos = (this.escribir - retardo - 1 + n) % n;
    const i = Math.floor(pos);
    const f = pos - i;
    return this.buffer[i] * (1 - f) + this.buffer[(i + 1) % n] * f;
  }

  // Cuánto moverse (hacia atrás o hacia delante) para que la onda siga sin cortes
  buscarSalto(sentido) {
    const n = this.buffer.length, b = this.buffer;
    const base = this.escribir - 1 - Math.round(this.retardo) + 2 * n;
    let mejor = this.saltoMin, puntaje = -Infinity;
    for (let salto = this.saltoMin; salto <= this.saltoMax; salto++) {
      let cruz = 0, energia = 1e-9;
      for (let k = 0; k < this.fundido * 2; k += 2) {
        const a = b[(base - k) % n];
        const c = b[(base - sentido * salto - k) % n];
        cruz += a * c;
        energia += c * c;
      }
      const p = cruz / Math.sqrt(energia);
      if (p > puntaje) { puntaje = p; mejor = salto; }
    }
    return sentido * mejor;
  }

  process(entradas, salidas, parametros) {
    const entrada = entradas[0][0];
    const salida = salidas[0][0];
    const semitonos = parametros.semitonos[0];
    const razon = Math.pow(2, semitonos / 12);
    // Margen para no leer lo que todavía no se escribió mientras dura el fundido
    const minimo = Math.max(0, razon - 1) * this.fundido + 32;
    const maximo = minimo + this.saltoMax;

    for (let i = 0; i < salida.length; i++) {
      const x = entrada ? entrada[i] : 0;
      this.buffer[this.escribir] = x;
      this.escribir = (this.escribir + 1) % this.buffer.length;
      if (semitonos === 0) { salida[i] = x; continue; }

      if (!this.resta && (this.retardo < minimo || this.retardo > maximo)) {
        const salto = this.buscarSalto(this.retardo < minimo ? 1 : -1);
        this.viejo = this.retardo;
        this.retardo = Math.max(1, this.retardo + salto);
        this.resta = this.fundido;
      }

      let y = this.leer(this.retardo);
      if (this.resta) {
        const g = this.resta / this.fundido; // 1 → 0
        y = y * (1 - g) + this.leer(this.viejo) * g;
        this.viejo = Math.max(0, this.viejo + 1 - razon);
        this.resta--;
      }
      this.retardo = Math.max(0, this.retardo + 1 - razon);
      salida[i] = y;
    }
    for (let c = 1; c < salidas[0].length; c++) salidas[0][c].set(salida);
    return true;
  }
}

registerProcessor('cambio-de-tono', CambioDeTono);
