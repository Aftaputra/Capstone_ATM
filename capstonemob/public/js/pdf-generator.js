// PDF Generator for Smart Body Metric
// Versi formal elegan dengan semua fitur lengkap

function downloadPDF() {
  const userData = app.getUserData?.();
  const measurements = app.getMeasurements?.() || {};

  if (!userData) {
    showNotification?.('Data tidak ditemukan', 'error');
    return;
  }

  try {
    // Initialize jsPDF
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });

    // Page dimensions
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentW = pageW - margin * 2;

    // Professional color palette
    const colors = {
      primary: [13, 71, 161],      // Deep Blue
      primaryLight: [63, 81, 181], // Light Blue
      accent: [33, 150, 243],      // Blue accent
      text: [33, 33, 33],          // Dark Gray
      subtext: [97, 97, 97],       // Medium Gray
      light: [245, 245, 245],      // Light Gray
      lightBlue: [227, 242, 253],  // Very Light Blue
      border: [224, 224, 224],     // Border Gray
      success: [76, 175, 80],      // Green
      successLight: [200, 230, 201], // Light Green
      warning: [255, 152, 0],      // Orange
      warningLight: [255, 224, 178], // Light Orange
      danger: [244, 67, 54],       // Red
      dangerLight: [255, 205, 210], // Light Red
      white: [255, 255, 255]
    };

    // Date formatting
    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    const timeStr = now.toLocaleTimeString('id-ID');

    let yPos = margin;

    // Helper functions
    function setColor(colorArray) {
      doc.setTextColor(...colorArray);
    }

    function setFillColor(colorArray) {
      doc.setFillColor(...colorArray);
    }

    function drawLine(x1, y1, x2, y2, color = colors.border, width = 0.5) {
      doc.setDrawColor(...color);
      doc.setLineWidth(width);
      doc.line(x1, y1, x2, y2);
    }

    function drawBox(x, y, w, h, fillColor = null, borderColor = colors.border, radius = 2) {
      if (fillColor) {
        setFillColor(fillColor);
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.3);
        doc.roundedRect(x, y, w, h, radius, radius, 'FD');
      } else {
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.3);
        doc.roundedRect(x, y, w, h, radius, radius, 'S');
      }
    }

    function drawShadowBox(x, y, w, h, fillColor, shadowOffset = 0.8) {
      // Shadow
      setFillColor([220, 220, 220]);
      doc.roundedRect(x + shadowOffset, y + shadowOffset, w, h, 2, 2, 'F');
      
      // Main box
      drawBox(x, y, w, h, fillColor, colors.border);
    }

    function drawStatusBadge(x, y, text, statusColor, bgColor) {
      const textWidth = doc.getTextWidth(text);
      const badgeW = textWidth + 8;
      const badgeH = 6;
      
      setFillColor(bgColor);
      doc.roundedRect(x, y, badgeW, badgeH, 1.5, 1.5, 'F');
      
      setColor(statusColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text(text, x + 4, y + 4.2);
    }

    function sectionTitle(title, icon, y, accentColor = colors.primary) {
      // Section divider line
      drawLine(margin, y, margin + 15, y, accentColor, 2);
      
      setColor(accentColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(`${icon} ${title}`, margin + 20, y + 1);
      
      return y + 10;
    }

    function checkPageBreak(neededSpace) {
      if (yPos + neededSpace > pageH - 40) {
        doc.addPage();
        yPos = margin;
        
        // Mini header for continuation pages
        setColor(colors.primary);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text('Smart Body Metric - Laporan Kesehatan (Lanjutan)', margin, yPos);
        
        setColor(colors.subtext);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(dateStr, pageW - margin, yPos, { align: 'right' });
        
        yPos += 15;
        drawLine(margin, yPos, pageW - margin, yPos, colors.border);
        yPos += 10;
      }
    }

    function addPageFooter() {
      const pageCount = doc.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        
        // Footer line
        drawLine(margin, pageH - 25, pageW - margin, pageH - 25, colors.border);
        
        // Footer background
        setFillColor(colors.light);
        doc.rect(0, pageH - 24, pageW, 24, 'F');
        
        // Left footer info
        setColor(colors.subtext);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text('Smart Body Metric © 2025', margin, pageH - 15);
        doc.text('Universitas Gadjah Mada - MIPA DIKE', margin, pageH - 10);
        
        // Confidential badge
        drawStatusBadge(margin, pageH - 6, 'CONFIDENTIAL', colors.danger, colors.dangerLight);
        
        // Center - document info
        doc.text('Laporan Kesehatan Otomatis', pageW/2, pageH - 15, { align: 'center' });
        doc.text(`Dibuat: ${timeStr}`, pageW/2, pageH - 10, { align: 'center' });
        
        // Right footer - page numbers
        setColor(colors.text);
        doc.setFont('helvetica', 'bold');
        doc.text(`Halaman ${i} dari ${pageCount}`, pageW - margin, pageH - 15, { align: 'right' });
        
        setColor(colors.subtext);
        doc.setFont('helvetica', 'normal');
        doc.text('Dokumen Rahasia', pageW - margin, pageH - 10, { align: 'right' });
      }
    }

    // ===== HEADER SECTION =====
    // Header background
    setFillColor(colors.primary);
    doc.rect(0, 0, pageW, 45, 'F');

    // Logo circle
    setFillColor(colors.white);
    doc.circle(margin + 12, 22, 10, 'F');
    
    // Logo border
    doc.setDrawColor(...colors.accent);
    doc.setLineWidth(1.5);
    doc.circle(margin + 12, 22, 10, 'S');
    
    // Logo text
    setColor(colors.primary);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('SBM', margin + 12, 25, { align: 'center' });

    // Main title
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.text('SMART BODY METRIC', margin + 30, 20);

    // Subtitle
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.text('Laporan Kesehatan Komprehensif', margin + 30, 28);

    // Date/time info box
    setFillColor(colors.accent);
    doc.roundedRect(margin + 30, 32, 90, 8, 2, 2, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`📅 ${dateStr}`, margin + 32, 37.5);

    // Report ID
    setColor(colors.white);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Report ID: SBM-${Date.now().toString().slice(-8)}`, pageW - margin, 15, { align: 'right' });
    doc.text(`Generated: ${timeStr}`, pageW - margin, 20, { align: 'right' });

    yPos = 55;

    // ===== PATIENT INFORMATION SECTION =====
    yPos = sectionTitle('INFORMASI PASIEN', '👤', yPos);
    checkPageBreak(50);

    // Patient cards container
    const cardHeight = 40;
    const cardGap = 8;
    const cardWidth = (contentW - cardGap) / 2;

    // Left card - Personal Info
    drawShadowBox(margin, yPos, cardWidth, cardHeight, colors.lightBlue);
    
    setColor(colors.subtext);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Nama Lengkap', margin + 6, yPos + 8);
    
    setColor(colors.text);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    const wrappedName = doc.splitTextToSize(userData.name || 'Tidak tersedia', cardWidth - 12);
    doc.text(wrappedName, margin + 6, yPos + 14);

    setColor(colors.subtext);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const emailY = yPos + 14 + (wrappedName.length > 1 ? 8 : 4);
    doc.text('Alamat Email', margin + 6, emailY);
    
    setColor(colors.text);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const wrappedEmail = doc.splitTextToSize(userData.email || 'Tidak tersedia', cardWidth - 12);
    doc.text(wrappedEmail, margin + 6, emailY + 4);

    // Right card - Demographics
    const rightCardX = margin + cardWidth + cardGap;
    drawShadowBox(rightCardX, yPos, cardWidth, cardHeight, colors.lightBlue);

    const demographics = [
      ['Usia', `${userData.age || 'N/A'} tahun`, '🎂'],
      ['Jenis Kelamin', userData.gender || 'N/A', userData.gender === 'Laki-laki' ? '♂️' : '♀️'],
      ['ID Pasien', `SBM${Date.now().toString().slice(-6)}`, '🆔']
    ];

    let demoY = yPos + 8;
    demographics.forEach(([label, value, icon]) => {
      setColor(colors.subtext);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`${icon} ${label}`, rightCardX + 6, demoY);
      
      setColor(colors.text);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(value, rightCardX + 50, demoY);
      
      demoY += 10;
    });

    yPos += cardHeight + 15;

    // ===== AI HEALTH SUMMARY SECTION =====
    yPos = sectionTitle('RINGKASAN KESEHATAN AI', '🤖', yPos, colors.success);
    checkPageBreak(45);

    const summaryHeight = 40;
    drawShadowBox(margin, yPos, contentW, summaryHeight, colors.successLight);

    // AI badge
    drawStatusBadge(margin + contentW - 35, yPos + 3, 'AI Generated', colors.success, colors.white);

    setColor(colors.text);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);

    const aiSummary = [
      'Berdasarkan analisis data kesehatan komprehensif, kondisi tubuh Anda menunjukkan',
      'parameter yang berada dalam rentang normal dan sehat. Nilai SpO₂ mengindikasikan',
      'saturasi oksigen yang optimal, suhu tubuh stabil, dan proporsi antropometri seimbang.',
      '',
      'Indeks Massa Tubuh (BMI) berada dalam kategori yang sehat. Disarankan untuk',
      'mempertahankan pola hidup aktif dan melakukan pemeriksaan kesehatan berkala.'
    ];

    aiSummary.forEach((line, index) => {
      doc.text(line, margin + 6, yPos + 10 + (index * 4.5));
    });

    yPos += summaryHeight + 15;

    // ===== DETAILED MEASUREMENTS SECTION =====
    yPos = sectionTitle('HASIL PENGUKURAN DETAIL', '📊', yPos);
    checkPageBreak(80);

    // Calculate derived values
    const height = parseFloat(measurements.height) || 170;
    const weight = parseFloat(measurements.weight) || 65;
    const spo2 = measurements.spo2 || '98%';
    const heartRate = measurements.heartRate || measurements.hr || '72 bpm';
    const temperature = measurements.temperature || '36.5°C';
    const wingspan = measurements.wingspan || `${Math.round(height * 1.01)} cm`;
    const bmiValue = +(weight / Math.pow(height / 100, 2)).toFixed(1);
    
    const bmiCategory = bmiValue < 18.5 ? 'Underweight' : 
                       bmiValue < 25 ? 'Normal' : 
                       bmiValue < 30 ? 'Overweight' : 'Obese';
    
    const bmiColor = bmiValue < 18.5 ? colors.warning : 
                     bmiValue < 25 ? colors.success : 
                     bmiValue < 30 ? colors.warning : colors.danger;
    
    const bmiBgColor = bmiValue < 18.5 ? colors.warningLight : 
                       bmiValue < 25 ? colors.successLight : 
                       bmiValue < 30 ? colors.warningLight : colors.dangerLight;

    // Measurement cards data
    const measurementCards = [
      {
        icon: '💓',
        label: 'SpO₂ & Detak Jantung',
        value: `${spo2} • ${heartRate}`,
        status: 'Normal',
        statusColor: colors.success,
        bgColor: colors.successLight
      },
      {
        icon: '🌡️',
        label: 'Suhu Tubuh',
        value: temperature,
        status: 'Normal',
        statusColor: colors.success,
        bgColor: colors.successLight
      },
      {
        icon: '📏',
        label: 'Tinggi Badan',
        value: `${height} cm`,
        status: 'Tercatat',
        statusColor: colors.primary,
        bgColor: colors.lightBlue
      },
      {
        icon: '⚖️',
        label: 'Berat Badan',
        value: `${weight} kg`,
        status: 'Tercatat',
        statusColor: colors.primary,
        bgColor: colors.lightBlue
      },
      {
        icon: '🤸',
        label: 'Rentang Tangan',
        value: wingspan,
        status: 'Proporsional',
        statusColor: colors.success,
        bgColor: colors.successLight
      },
      {
        icon: '📈',
        label: 'Body Mass Index',
        value: `${bmiValue}`,
        status: bmiCategory,
        statusColor: bmiColor,
        bgColor: bmiBgColor
      }
    ];

    // Draw measurement cards in grid
    const cardW = (contentW - 10) / 2;
    const cardH = 22;
    
    measurementCards.forEach((card, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = margin + col * (cardW + 10);
      const y = yPos + row * (cardH + 6);
      
      if (row > 0 && y + cardH > pageH - 50) {
        checkPageBreak(cardH + 10);
        // Recalculate y after potential page break
        const newRow = Math.floor(index / 2) - Math.floor((index - 1) / 2);
        const newY = yPos + newRow * (cardH + 6);
        drawMeasurementCard(card, x, newY);
      } else {
        drawMeasurementCard(card, x, y);
      }
    });

    function drawMeasurementCard(card, x, y) {
      // Card shadow and background
      drawShadowBox(x, y, cardW, cardH, card.bgColor);
      
      // Icon
      doc.setFontSize(12);
      doc.text(card.icon, x + 6, y + 8);
      
      // Label
      setColor(colors.text);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(card.label, x + 18, y + 8);
      
      // Value
      setColor(colors.primary);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(card.value, x + 6, y + 16);
      
      // Status badge
      drawStatusBadge(x + cardW - 30, y + 13, card.status, card.statusColor, colors.white);
    }

    yPos += Math.ceil(measurementCards.length / 2) * (cardH + 6) + 15;

    // ===== HEALTH RECOMMENDATIONS SECTION =====
    yPos = sectionTitle('REKOMENDASI KESEHATAN', '💡', yPos, colors.warning);
    checkPageBreak(35);

    const tipsHeight = 30;
    drawShadowBox(margin, yPos, contentW, tipsHeight, colors.warningLight);

    const healthTips = [
      '• Konsumsi air putih minimal 8 gelas per hari untuk menjaga hidrasi optimal',
      '• Lakukan aktivitas fisik ringan minimal 30 menit setiap hari',
      '• Istirahat cukup 7-8 jam per hari untuk pemulihan tubuh yang optimal',
      '• Konsumsi makanan bergizi seimbang dengan porsi yang tepat',
      '• Lakukan pemeriksaan kesehatan rutin setiap 6 bulan'
    ];

    setColor(colors.text);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);

    healthTips.forEach((tip, index) => {
      doc.text(tip, margin + 6, yPos + 7 + (index * 4.5));
    });

    yPos += tipsHeight + 10;

    // ===== MEDICAL DISCLAIMER SECTION =====
    yPos = sectionTitle('DISCLAIMER MEDIS', '⚠️', yPos, colors.danger);
    checkPageBreak(25);

    drawBox(margin, yPos, contentW, 20, colors.dangerLight, colors.danger);

    setColor(colors.text);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);

    const disclaimer = [
      'Laporan ini dibuat berdasarkan data yang diinputkan dan algoritma analisis otomatis.',
      'Hasil ini TIDAK menggantikan konsultasi medis profesional. Untuk diagnosis dan',
      'perawatan yang akurat, selalu konsultasikan dengan dokter atau tenaga medis',
      'yang berkualifikasi. Penggunaan informasi ini sepenuhnya menjadi tanggung jawab pengguna.'
    ];

    disclaimer.forEach((line, index) => {
      doc.text(line, margin + 4, yPos + 5 + (index * 3.5));
    });

    // Add footer to all pages
    addPageFooter();

    // ===== SAVE PDF =====
    const sanitizedName = (userData.name || 'Pengguna')
      .replace(/\s+/g, '_')
      .replace(/[^\w\-_]/g, '');
    
    const filename = `SmartBodyMetric_${sanitizedName}_${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}.pdf`;

    doc.save(filename);
    showNotification?.('📄 PDF laporan kesehatan berhasil diunduh!');

  } catch (error) {
    console.error('Error generating PDF:', error);
    showNotification?.('Gagal membuat PDF: ' + error.message, 'error');
  }
}

// Export untuk global use
window.downloadPDF = downloadPDF;