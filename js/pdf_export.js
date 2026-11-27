/**
 * PresuVoz Pro — Exportador Editorial PDF A4 (jsPDF) + Mensajes WhatsApp
 */

(function (PV) {
  'use strict';

  const { TEMPLATES, FINISHES, formatMoney } = PV.BOM;

function hexToRgb(hex) {
  const clean = String(hex || '#8B5A2B').replace('#', '');
  if (clean.length !== 6) return [139, 90, 43];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [Number.isFinite(r) ? r : 139, Number.isFinite(g) ? g : 90, Number.isFinite(b) ? b : 43];
}

function formatDateEs(date = new Date()) {
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(date);
}

function buildConfigSummary(params) {
  const items = [];
  if (params.puertas > 0) items.push(`${params.puertas} ${params.puertas === 1 ? 'puerta' : 'puertas'}${params.corredizas ? ' corredizas' : ''}`);
  if (params.cajones > 0) items.push(`${params.cajones} ${params.cajones === 1 ? 'cajón' : 'cajones'}`);
  if (params.estantes > 0) items.push(`${params.estantes} ${params.estantes === 1 ? 'estante' : 'estantes'}`);
  if (params.divisiones > 0) items.push(`${params.divisiones} div. ${params.divisiones === 1 ? 'vertical' : 'verticales'}`);
  if (params.mesada) items.push('Mesada incluida');
  if (params.patasHierro) items.push('Estructura hierro');
  if (params.nichoAbierto) items.push('Nicho abierto');
  return items.length ? items.join(' · ') : 'Estructura estándar';
}

function exportQuotePDF({
  quoteNumber = 'PV-1001',
  clientName = 'Cliente',
  clientPhone = '',
  projectNotes = '',
  bom,
  settings,
  snapshotDataUrl,
  showBreakdown = false
}) {
  const jsPDFClass = window.jspdf && window.jspdf.jsPDF;
  if (!jsPDFClass) {
    throw new Error('La librería jsPDF no está disponible aún (revisá tu conexión la primera vez para guardarla offline).');
  }

  const doc = new jsPDFClass({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const p = bom.params;
  const tpl = TEMPLATES[p.template];
  const finish = FINISHES[p.acabado] || FINISHES.roble_kendal;
  const cur = settings.moneda || 'ARS';

  const ink = [28, 25, 23];
  const muted = [92, 86, 80];
  const alabaster = [247, 244, 238];
  const birch = [239, 234, 224];
  const accent = hexToRgb(settings.accentColor || '#8B5A2B');
  const brass = [180, 123, 50];
  const green = [47, 82, 51];

  // Franja superior de color del taller
  doc.setFillColor(...accent);
  doc.rect(0, 0, 210, 4, 'F');

  // Header editorial Alabastro
  doc.setFillColor(...alabaster);
  doc.rect(0, 4, 210, 34, 'F');

  let headerTextX = 16;
  if (settings.logoDataUrl && typeof settings.logoDataUrl === 'string' && settings.logoDataUrl.startsWith('data:image/')) {
    try {
      const logoProps = doc.getImageProperties(settings.logoDataUrl);
      const lRatio = logoProps.width / Math.max(1, logoProps.height);
      let lH = 18;
      let lW = lH * lRatio;
      if (lW > 26) {
        lW = 26;
        lH = lW / lRatio;
      }
      const lY = 4 + (34 - lH) / 2;
      const fmt = settings.logoDataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(settings.logoDataUrl, fmt, 16, lY, lW, lH, undefined, 'FAST');
      headerTextX = 16 + lW + 4.5;
    } catch (_) {
      headerTextX = 16;
    }
  }

  doc.setTextColor(...ink);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(headerTextX > 20 ? 15.5 : 18);
  const titleLines = doc.splitTextToSize(String(settings.nombreTaller || 'Atelier Madera & Oficio'), 132 - headerTextX);
  doc.text(titleLines[0], headerTextX, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...muted);
  const subParts = [];
  if (settings.ciudad) subParts.push(settings.ciudad);
  if (settings.whatsapp) subParts.push(`WhatsApp: ${settings.whatsapp}`);
  if (settings.aliasPago) subParts.push(`Alias/CBU: ${settings.aliasPago}`);
  const subWrapped = doc.splitTextToSize(subParts.join('  ·  ') || 'Carpintería a medida y diseño 3D', 136 - headerTextX);
  doc.text(subWrapped.slice(0, 2), headerTextX, 23.5);

  // Bloque derecho N° Presupuesto
  doc.setTextColor(...accent);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`PRESUPUESTO ${quoteNumber}`, 194, 16, { align: 'right' });

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const validity = Number(settings.validezDias) || 7;
  doc.text(`Emisión: ${formatDateEs()}  ·  Validez: ${validity} días`, 194, 23, { align: 'right' });
  doc.text(`Modalidad: ${showBreakdown ? 'Con desglose técnico' : 'Precio final cerrado'}`, 194, 29, { align: 'right' });

  // Línea divisoria
  doc.setDrawColor(218, 210, 198);
  doc.setLineWidth(0.35);
  doc.line(16, 38, 194, 38);

  // Bloque Cliente
  let y = 46;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(225, 218, 207);
  doc.roundedRect(16, y - 4, 178, 17, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...muted);
  doc.text('PREPARADO PARA', 20, y + 1.5);
  doc.text('PROYECTO', 112, y + 1.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...ink);
  doc.text(`${clientName || 'Cliente'}${clientPhone ? ` (${clientPhone})` : ''}`, 20, y + 8);
  doc.text(`${tpl.name} · ${finish.label}`, 112, y + 8);

  // Zona Render 3D + Ficha Técnica
  y = 66;
  const imgBoxW = 104;
  const imgBoxH = 72;

  doc.setFillColor(...alabaster);
  doc.setDrawColor(220, 212, 200);
  doc.roundedRect(16, y, imgBoxW, imgBoxH, 2.5, 2.5, 'FD');

  if (snapshotDataUrl) {
    try {
      const props = doc.getImageProperties(snapshotDataUrl);
      const ratio = props.width / props.height;
      const pad = 1.2;
      let drawW = imgBoxW - pad * 2;
      let drawH = drawW / ratio;
      if (drawH > imgBoxH - pad * 2) {
        drawH = imgBoxH - pad * 2;
        drawW = drawH * ratio;
      }
      const dx = 16 + (imgBoxW - drawW) / 2;
      const dy = y + (imgBoxH - drawH) / 2;
      const snapFmt = snapshotDataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(snapshotDataUrl, snapFmt, dx, dy, drawW, drawH, undefined, 'FAST');
      // Borde sutil encima para enmarcar el render limpio
      doc.setDrawColor(214, 206, 194);
      doc.setLineWidth(0.3);
      doc.roundedRect(16, y, imgBoxW, imgBoxH, 2.5, 2.5, 'S');
    } catch (e) {
      doc.setFontSize(9);
      doc.setTextColor(...muted);
      doc.text('Vista 3D paramétrica', 16 + imgBoxW / 2, y + imgBoxH / 2, { align: 'center' });
    }
  }

  // Ficha técnica derecha
  const specX = 125;
  const specW = 69;
  doc.setFillColor(...birch);
  doc.roundedRect(specX, y, specW, imgBoxH, 2.5, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...accent);
  doc.text('ESPECIFICACIONES TÉCNICAS', specX + 5, y + 8);

  const specs = [
    ['Tipología', tpl.name],
    ['Dimensiones', `${p.ancho} × ${p.alto} × ${p.profundidad} cm`],
    ['Material base', `Melamina 18mm · ${finish.label}`],
    ['Fondo', 'MDF 3mm encastrado'],
    ['Tapacanto', `PVC ${bom.resumen.tapacantoMl} ml`],
    ['Configuración', buildConfigSummary(p)],
    ['Plazo taller', `~${Math.max(5, Math.ceil(bom.resumen.horasTaller / 5) + 4)} días hábiles`]
  ];

  let sy = y + 15;
  for (const [k, v] of specs) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    doc.text(k, specX + 5, sy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...ink);
    const wrapped = doc.splitTextToSize(String(v), specW - 10);
    doc.text(wrapped[0], specX + 5, sy + 3.8);
    sy += 8.0;
  }

  // Tabla de Presupuesto
  y = 146;
  doc.setFillColor(...accent);
  doc.rect(16, y, 178, 8.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('CONCEPTO Y ALCANCE DEL TRABAJO', 20, y + 5.7);
  doc.text('IMPORTE', 190, y + 5.7, { align: 'right' });

  y += 8.5;
  const rows = [];

  if (showBreakdown) {
    // Prorrateo proporcional del margen sobre las categorías visibles al cliente
    // para que los ítems sumen EXACTAMENTE precioFinal sin exponer margen interno.
    const rawItems = [
      {
        title: `Placas Melamina 18mm (${finish.label}) + Fondo MDF 3mm`,
        detail: `${bom.resumen.placas18Comprar} placa/s 18mm (275×183 cm) + tapacanto PVC (${bom.resumen.tapacantoMl} ml)`,
        cost: bom.costos.costoMelamina + bom.costos.costoMdf + bom.costos.costoTapacanto
      },
      {
        title: 'Herrajes de primera línea',
        detail: [
          bom.herrajes.bisagras ? `${bom.herrajes.bisagras} bisagras cazoleta` : '',
          bom.herrajes.correderas ? `${bom.herrajes.correderas} pares correderas telesc.` : '',
          bom.herrajes.tiradores ? `${bom.herrajes.tiradores} tiradores` : '',
          bom.herrajes.barrales ? 'barral cromado' : '',
          bom.herrajes.kitsCorredizo ? 'kit rieles corredizos' : ''
        ].filter(Boolean).join(', ') || 'Fijaciones y ensamblaje oculto',
        cost: bom.costos.costoHerrajes
      }
    ];

    if (bom.costos.costoExtras > 0) {
      const extraDesc = [];
      if (p.mesada) extraDesc.push(`Mesada (${bom.resumen.areaMesadaM2} m²)`);
      if (bom.herrajes.incluyeEstructuraHierro) extraDesc.push('Estructura hierro pintado');
      rawItems.push({
        title: 'Adicionales especiales incluidos',
        detail: extraDesc.join(' + '),
        cost: bom.costos.costoExtras
      });
    }

    rawItems.push({
      title: 'Corte de precisión, pegado de cantos, armado e instalación',
      detail: `${bom.resumen.totalPiezas} piezas cortadas a medida · terminación de taller`,
      cost: bom.costos.costoManoObra
    });

    const baseSum = rawItems.reduce((acc, it) => acc + it.cost, 0) || 1;
    let accumulated = 0;
    rawItems.forEach((it, idx) => {
      let itemPrice;
      if (idx === rawItems.length - 1) {
        itemPrice = bom.costos.precioFinal - accumulated;
      } else {
        itemPrice = Math.round((it.cost / baseSum) * bom.costos.precioFinal);
        accumulated += itemPrice;
      }
      rows.push({ title: it.title, detail: it.detail, amount: itemPrice });
    });
  } else {
    rows.push({
      title: `${tpl.name} a medida (${p.ancho} × ${p.alto} × ${p.profundidad} cm) — ${finish.label}`,
      detail: `Fabricación integral en melamina 18mm con tapacanto PVC, fondo MDF 3mm, ${buildConfigSummary(p)}, herrajes completos y armado profesional.`,
      amount: bom.costos.precioFinal
    });
  }

  rows.forEach((r, idx) => {
    const detailLines = doc.splitTextToSize(r.detail, 130);
    const rowH = Math.max(11.5, 7 + detailLines.length * 3.8);

    doc.setFillColor(idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 243);
    doc.setDrawColor(228, 222, 212);
    doc.rect(16, y, 178, rowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...ink);
    doc.text(r.title, 20, y + 5.0);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.0);
    doc.setTextColor(...muted);
    doc.text(detailLines, 20, y + 9.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(...ink);
    doc.text(formatMoney(r.amount, cur), 190, y + 6.0, { align: 'right' });

    y += rowH;
  });

  // Cuadro de Totales + Seña
  y += 5;
  const boxX = 104;
  const boxW = 90;
  doc.setFillColor(...alabaster);
  doc.setDrawColor(...accent);
  doc.setLineWidth(0.5);
  doc.roundedRect(boxX, y, boxW, 31, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(...ink);
  doc.text('TOTAL PRESUPUESTADO', boxX + 5, y + 7.5);
  doc.setFontSize(13);
  doc.setTextColor(...accent);
  doc.text(formatMoney(bom.costos.precioFinal, cur), boxX + boxW - 5, y + 8, { align: 'right' });

  doc.setDrawColor(218, 210, 198);
  doc.setLineWidth(0.25);
  doc.line(boxX + 5, y + 11.5, boxX + boxW - 5, y + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...green);
  doc.text(`Seña para congelar precio (${bom.costos.senaPct}%):`, boxX + 5, y + 18.2);
  doc.text(formatMoney(bom.costos.sena, cur), boxX + boxW - 5, y + 18.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...muted);
  doc.text('Saldo contra entrega:', boxX + 5, y + 25.2);
  doc.text(formatMoney(bom.costos.saldo, cur), boxX + boxW - 5, y + 25.2, { align: 'right' });

  // Datos de pago a la izquierda del cuadro de totales
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...ink);
  doc.text('Datos para confirmar obra:', 16, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...muted);
  if (settings.aliasPago) {
    doc.text(`Alias / CBU: ${settings.aliasPago}`, 16, y + 11.5);
  } else {
    doc.text('Consultar datos bancarios / efectivo al confirmar.', 16, y + 11.5);
  }
  if (projectNotes) {
    const noteLines = doc.splitTextToSize(`Notas: ${projectNotes}`, 82);
    doc.text(noteLines.slice(0, 3), 16, y + 18);
  }

  // Condiciones generales al pie
  y += 35.5;
  doc.setDrawColor(222, 215, 205);
  doc.line(16, y, 194, y);
  y += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...brass);
  doc.text('CONDICIONES Y VALIDEZ', 16, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(...muted);
  const termsLines = doc.splitTextToSize(String(settings.condiciones || ''), 178);
  const shownTerms = termsLines.slice(0, 3);
  doc.text(shownTerms, 16, y + 4.3);

  // Bloque formal de Conformidad y Aceptación del Cliente
  const signY = Math.min(263, Math.max(255, y + 5 + shownTerms.length * 3.6 + 3));
  doc.setFillColor(...alabaster);
  doc.setDrawColor(214, 206, 194);
  doc.setLineWidth(0.35);
  doc.roundedRect(16, signY, 178, 21, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...accent);
  doc.text('CONFORMIDAD Y ACEPTACIÓN DEL CLIENTE', 20, signY + 5);

  doc.setDrawColor(168, 160, 148);
  doc.setLineWidth(0.3);
  // 3 campos de firma en obra
  doc.line(20, signY + 14.5, 86, signY + 14.5);
  doc.line(94, signY + 14.5, 154, signY + 14.5);
  doc.line(162, signY + 14.5, 190, signY + 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text('Firma del Cliente', 53, signY + 18.5, { align: 'center' });
  doc.text('Aclaración / DNI', 124, signY + 18.5, { align: 'center' });
  doc.text('Fecha', 176, signY + 18.5, { align: 'center' });

  doc.setFontSize(7.5);
  doc.setTextColor(145, 138, 130);
  doc.text(`Generado con ${settings.nombreTaller || 'PresuVoz Pro'} · Estudio 3D Paramétrico`, 105, 290, { align: 'center' });

  const safeClient = String(clientName || 'Cliente').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const filename = `Presupuesto_${quoteNumber}_${safeClient}.pdf`;
  doc.save(filename);
  return filename;
}

function buildWhatsAppQuoteMessage({ quoteNumber, clientName, bom, settings }) {
  const p = bom.params;
  const tpl = TEMPLATES[p.template];
  const finish = FINISHES[p.acabado] || FINISHES.roble_kendal;
  const cur = settings.moneda || 'ARS';

  const lines = [
    `Hola${clientName && clientName !== 'Cliente' ? ` ${clientName}` : ''}! Te paso el presupuesto *${quoteNumber}* de *${settings.nombreTaller}*:`,
    '',
    `🪵 *${tpl.name} a medida*`,
    `• Medidas: *${p.ancho} × ${p.alto} × ${p.profundidad} cm*`,
    `• Material: Melamina 18mm (${finish.label}) + fondo MDF 3mm`,
    `• Detalle: ${buildConfigSummary(p)}`,
    '',
    `💰 *Total:* ${formatMoney(bom.costos.precioFinal, cur)}`,
    `🔒 *Seña (${bom.costos.senaPct}%) para congelar precio de placas:* ${formatMoney(bom.costos.sena, cur)}`,
    `📦 *Saldo contra entrega:* ${formatMoney(bom.costos.saldo, cur)}`,
    `⏳ Validez: ${Number(settings.validezDias) || 7} días`
  ];

  if (settings.aliasPago) {
    lines.push(`🏦 Alias/CBU: ${settings.aliasPago}`);
  }
  lines.push('', 'Cualquier ajuste de medidas o color lo vemos al instante. ¡Quedo atento!');
  return lines.join('\n');
}

function buildWhatsAppFollowupMessage({ quote, settings }) {
  const p = quote.params;
  const tpl = TEMPLATES[p?.template] || TEMPLATES.bajo_mesada;
  const cur = quote.currency || settings.moneda || 'ARS';
  const name = quote.client_name && quote.client_name !== 'Cliente' ? ` ${quote.client_name}` : '';

  return [
    `Hola${name}! ¿Cómo estás?`,
    `Te escribo de *${settings.nombreTaller}* para consultar si pudiste revisar el presupuesto *${quote.quote_number}* por el *${tpl.name}* (${p.ancho}×${p.alto}×${p.profundidad} cm) de ${formatMoney(quote.total_amount, cur)}.`,
    '',
    `Te aviso porque estamos cerrando compras de placas esta semana y si lo confirmás con la seña te mantenemos el precio congelado. ¿Querés que ajustemos algo o avanzamos?`
  ].join('\n');
}

async function openWhatsApp({ phone = '', text, preferWebShare = false }) {
  if (preferWebShare && navigator.share) {
    try {
      await navigator.share({ title: 'Presupuesto Carpintería', text });
      return { method: 'webshare' };
    } catch (_) {
      // Continúa a wa.me si el usuario cancela o falla
    }
  }
  const cleanPhone = String(phone || '').replace(/[^\d]/g, '');
  const base = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://wa.me/';
  const url = `${base}?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  return { method: 'wa.me', url };
}

  PV.PDF = {
    exportQuotePDF,
    buildWhatsAppQuoteMessage,
    buildWhatsAppFollowupMessage,
    openWhatsApp
  };
})(window.PresuVoz = window.PresuVoz || {});
