// Sizes refer to the decoded HTTP bodies, including the base64 wrapper on Main.
// Content-Length can describe compressed bytes, unlike fetch's response stream.
async function loadRS7(files) {
  const bar = document.getElementById('introBar');
  const label = document.querySelector('#intro .w');
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  let downloaded = 0;
  const controller = new AbortController();
  async function download({url, wrapped}) {
    const resetTimer = () => setTimeout(() => controller.abort(), 60000);
    let timer = resetTimer();
    try {
      const response = await fetch(url, {signal: controller.signal});
      if (!response.ok) throw new Error(url + ' HTTP ' + response.status);
      const reader = response.body.getReader();
      const chunks = [];
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        clearTimeout(timer);
        timer = resetTimer();
        chunks.push(value);
        downloaded += value.byteLength;
        const progress = Math.min(99, Math.floor(downloaded * 100 / total));
        bar.style.width = progress + '%';
        label.textContent = 'Loading ' + progress + '%';
      }
      const blob = new Blob(chunks);
      if (!wrapped) return blob.arrayBuffer();
      // Read the existing data assignment without executing downloaded JS.
      const source = (await blob.text()).trim();
      const prefix = 'window.CAR_GLB_B64="';
      if (!source.startsWith(prefix) || !source.endsWith('";')) throw new Error('Invalid model data');
      const bin = atob(source.slice(prefix.length, -2));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    } finally {
      clearTimeout(timer);
    }
  }
  try {
    const buffers = await Promise.all(files.map(download));
    label.textContent = 'Preparing 3D';
    bar.style.width = '100%';
    await MeshoptDecoder.ready;
    const loader = new THREE.GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    return await Promise.all(buffers.map(buffer => new Promise((resolve, reject) =>
      loader.parse(buffer, '', resolve, reject))));
  } finally {
    controller.abort();
  }
}
