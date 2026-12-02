(function () {
  var root = document.querySelector('[data-share]');
  if (!root) return;

  var data = {
    name: root.getAttribute('data-name') || '',
    sci: root.getAttribute('data-sci') || '',
    iucn: root.getAttribute('data-iucn') || '',
    iucnLabel: root.getAttribute('data-iucn-label') || '',
    img: root.getAttribute('data-img') || '',
    url: root.getAttribute('data-url') || location.href,
    facts: []
  };

  try {
    data.facts = JSON.parse(root.getAttribute('data-facts') || '[]');
  } catch (e) {
    data.facts = [];
  }

  var W = 1080;
  var H = 1350;
  var PAD = 72;

  function wrap(ctx, text, x, y, maxWidth, lineHeight) {
    var words = text.split(' ');
    var line = '';
    var lines = [];
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    lines.forEach(function (l, idx) {
      ctx.fillText(l, x, y + idx * lineHeight);
    });
    return y + (lines.length - 1) * lineHeight;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  function drawCover(ctx, img) {
    var scale = Math.max(W / img.width, H / img.height);
    var w = img.width * scale;
    var h = img.height * scale;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  }

  async function build() {
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0a0a0b';
    ctx.fillRect(0, 0, W, H);

    if (data.img) {
      try {
        var img = await loadImage(data.img);
        drawCover(ctx, img);
      } catch (e) {
        /* 图片加载失败时保留纯色底 */
      }
    }

    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(10,10,11,0.62)');
    grad.addColorStop(0.16, 'rgba(10,10,11,0.34)');
    grad.addColorStop(0.38, 'rgba(10,10,11,0.55)');
    grad.addColorStop(0.62, 'rgba(10,10,11,0.92)');
    grad.addColorStop(1, 'rgba(10,10,11,0.99)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#d9b26a';
    ctx.font = '500 22px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 14;
    ctx.fillText('WORLD MAMMALS', PAD, 118);
    ctx.shadowBlur = 0;

    var nameY = 880;
    ctx.fillStyle = '#eae6de';
    ctx.font = '400 92px Georgia, "Times New Roman", serif';
    var lastY = wrap(ctx, data.name, PAD, nameY, W - PAD * 2, 98);

    ctx.fillStyle = '#c4bfb5';
    ctx.font = 'italic 38px Georgia, "Times New Roman", serif';
    ctx.fillText(data.sci, PAD, lastY + 64);

    if (data.iucn) {
      var badgeY = lastY + 108;
      var label = data.iucn + ' · ' + data.iucnLabel;
      ctx.font = '500 20px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
      var tw = ctx.measureText(label).width;
      ctx.strokeStyle = '#c19a4b';
      ctx.lineWidth = 2;
      ctx.strokeRect(PAD, badgeY, tw + 40, 46);
      ctx.fillStyle = '#c19a4b';
      ctx.fillText(label, PAD + 20, badgeY + 31);
    }

    var lineY = H - 220;
    ctx.strokeStyle = 'rgba(234,230,222,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, lineY);
    ctx.lineTo(W - PAD, lineY);
    ctx.stroke();

    var facts = data.facts.slice(0, 3);
    var colW = (W - PAD * 2) / Math.max(facts.length, 1);
    facts.forEach(function (f, i) {
      var x = PAD + colW * i;
      ctx.fillStyle = '#8b867d';
      ctx.font = '500 17px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
      ctx.fillText(String(f.label).toUpperCase(), x, lineY + 46);
      ctx.fillStyle = '#eae6de';
      ctx.font = '400 32px Georgia, "Times New Roman", serif';
      ctx.fillText(String(f.value), x, lineY + 90);
    });

    ctx.fillStyle = '#8b867d';
    ctx.font = '400 20px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.fillText('worldmammals.com', PAD, H - 52);

    return canvas;
  }

  function download(canvas) {
    var a = document.createElement('a');
    a.download = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-world-mammals.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  }

  var btnCard = root.querySelector('[data-act="card"]');
  var btnX = root.querySelector('[data-act="x"]');
  var btnPin = root.querySelector('[data-act="pin"]');

  if (btnCard) {
    btnCard.addEventListener('click', async function () {
      var original = btnCard.textContent;
      btnCard.textContent = 'Generating…';
      btnCard.disabled = true;
      try {
        var canvas = await build();
        download(canvas);
        btnCard.textContent = 'Saved';
        setTimeout(function () {
          btnCard.textContent = original;
          btnCard.disabled = false;
        }, 1800);
      } catch (e) {
        btnCard.textContent = 'Failed — try again';
        setTimeout(function () {
          btnCard.textContent = original;
          btnCard.disabled = false;
        }, 2200);
      }
    });
  }

  if (btnX) {
    btnX.addEventListener('click', function () {
      var text = data.name + ' (' + data.sci + ') — ' + data.iucnLabel + ', on World Mammals.';
      var u = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(data.url);
      window.open(u, '_blank', 'noopener');
    });
  }

  if (btnPin) {
    btnPin.addEventListener('click', function () {
      var slug = location.pathname.split('/').pop().replace(/\.html$/, '');
      var media = new URL('../assets/share/' + slug + '.jpg', location.href).href;
      var desc = data.name + ' (' + data.sci + ') — ' + data.iucnLabel;
      var u = 'https://pinterest.com/pin/create/button/?url=' + encodeURIComponent(data.url) +
        '&media=' + encodeURIComponent(media) +
        '&description=' + encodeURIComponent(desc);
      window.open(u, '_blank', 'noopener');
    });
  }
})();
