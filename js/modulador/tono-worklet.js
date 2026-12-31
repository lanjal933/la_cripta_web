// Cambia el tono en vivo: dos lectores recorren una línea de retardo a otra velocidad y se funden
// entre sí (uno sube mientras el otro salta), así no se oyen los cortes.
class CambioDeTono extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'semitonos', defaultValue: 0, minValue: -24, maxValue: 24, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.buffer = new Float32Array(16384);
    this.escribir = 0;
    this.retardo = 0;
    this.ventana = Math.round(sampleRate * 0.05); // 50 ms: buen punto medio para voz hablada
  }

  leer(retardo) {
    const n = this.buffer.length;
    const pos = (this.escribir - retardo - 1 + n) % n;
    const i = Math.floor(pos);
    const f = pos - i;
    return this.buffer[i] * (1 - f) + this.buffer[(i + 1) % n] * f;
  }

  process(entradas, salidas, parametros) {
    const entrada = entradas[0][0];
    const salida = salidas[0][0];
    const semitonos = parametros.semitonos[0];
    const razon = Math.pow(2, semitonos / 12);
    const W = this.ventana;

    for (let i = 0; i < salida.length; i++) {
      const x = entrada ? entrada[i] : 0;
      this.buffer[this.escribir] = x;
      this.escribir = (this.escribir + 1) % this.buffer.length;
      if (semitonos === 0) { salida[i] = x; continue; }

      this.retardo = (this.retardo + 1 - razon + W) % W;
      const otro = (this.retardo + W / 2) % W;
      const g = Math.sin(Math.PI * this.retardo / W);
      salida[i] = this.leer(this.retardo) * g * g + this.leer(otro) * (1 - g * g);
    }
    for (let c = 1; c < salidas[0].length; c++) salidas[0][c].set(salida);
    return true;
  }
}

registerProcessor('cambio-de-tono', CambioDeTono);
