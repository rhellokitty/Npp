/**
 * PT Nusantara Puncak Perkasa — Public Website CMS Synchronization Engine
 * Sinkronisasi konten Company Profile (Katalog, Hero & Profil, Testimoni, Kontak & WA)
 * antara Portal Admin (internal/cms-web.html) dan Web Publik (index.html / product-detail.html).
 */
(function () {
  'use strict';

  var CMS_STORAGE_KEY = 'npp_public_cms_v1';

  function buildDefaultProductsFromWindow() {
    var src = window.NPP_PRODUCTS || {};
    var list = [];
    Object.keys(src).forEach(function (key) {
      var p = src[key];
      if (!p) return;
      var metrics = Array.isArray(p.keyMetrics) ? p.keyMetrics : [];
      list.push({
        id: String(p.id || key),
        sku: p.sku || ('WEB-PROD-' + key),
        name: p.name || '',
        subtitle: p.subtitle || '',
        category: p.category || 'Battery',
        price: p.price || 'Hubungi Sales',
        priceNote: p.priceNote || 'Penawaran Formal B2B',
        badge: p.discount || p.badge || 'NPP Official',
        detailBadge: p.badge || 'Ready Stock • Gudang Pusat',
        image: p.image || 'assets/product/RITAR.webp',
        gallery: Array.isArray(p.gallery) && p.gallery.length ? p.gallery.slice() : [p.image || 'assets/product/RITAR.webp'],
        description: p.description || '',
        rating: p.rating || '5.0',
        reviewsCount: Number(p.reviewsCount) || 35,
        unitOverview: Array.isArray(p.unitOverview) ? p.unitOverview.slice() : [
          'Didistribusikan resmi oleh PT Nusantara Puncak Perkasa',
          'Dukungan garansi resmi & purna jual teknis B2B'
        ],
        metric1Label: metrics[0] ? metrics[0].label : 'Tegangan / Kapasitas',
        metric1Value: metrics[0] ? metrics[0].value : '-',
        metric1Sub: metrics[0] ? metrics[0].sub : '',
        metric2Label: metrics[1] ? metrics[1].label : 'Efisiensi / Siklus',
        metric2Value: metrics[1] ? metrics[1].value : '-',
        metric2Sub: metrics[1] ? metrics[1].sub : '',
        metric3Label: metrics[2] ? metrics[2].label : 'Garansi',
        metric3Value: metrics[2] ? metrics[2].value : 'Resmi NPP',
        metric3Sub: metrics[2] ? metrics[2].sub : 'Garansi Distributor',
        metric4Label: metrics[3] ? metrics[3].label : 'Aplikasi',
        metric4Value: metrics[3] ? metrics[3].value : 'Industri B2B',
        metric4Sub: metrics[3] ? metrics[3].sub : '',
        modCategories: Array.isArray(p.modCategories) ? p.modCategories : [],
        specs: p.specs || { engine: [], chassis: [], dimensions: [] },
        visible: true
      });
    });
    return list;
  }

  function createDefaultCmsData() {
    return {
      version: '1.0.0',
      updatedAt: '',
      hero: {
        titleLine1: 'Powering Your',
        titleHighlight: 'Continuity',
        titleLine2: 'Solusi Kelistrikan Terpercaya',
        subtitle: 'PT. Nusantara Puncak Perkasa merupakan distributor produk kelistrikan yang menyediakan berbagai solusi kebutuhan daya listrik: Uninterruptible Power Supply (UPS), Baterai, Stabilizer, Genset, dan Solar Cell untuk mendukung keandalan bisnis Anda.',
        mainImage: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&fm=webp&w=1000&q=80',
        sideImage: 'assets/hero-control-room.webp',
        ratingTitle: '250+ Proyek Industri Indonesia',
        ratingSub: '99.98% Proteksi Uptime',
        highlight1Title: 'Enterprise Modular UPS',
        highlight1Meta: '10 kVA – 500 kVA',
        highlight1Img: 'assets/battery-rack-system.webp',
        highlight2Title: 'Industrial Battery Rack',
        highlight2Meta: 'LiFePO4 & VRLA Deep Cycle',
        highlight2Img: 'assets/industrial-battery-rack.webp'
      },
      stats: [
        { number: '10.000+', desc: 'SKU produk sistem daya dan suku cadang industri siap distribusi tepat waktu.' },
        { number: '250+', desc: 'Proyek instalasi dan pengadaan fasilitas kritikal selesai dengan zero incident.' },
        { number: '99.98%', desc: 'Tingkat keandalan daya dan proteksi downtime operasional bisnis mitra.' }
      ],
      about: {
        heading: 'Solusi Kelistrikan Terpercaya untuk Keandalan Bisnis Anda.',
        desc: 'PT. Nusantara Puncak Perkasa merupakan perusahaan distributor produk kelistrikan yang menyediakan berbagai solusi kebutuhan daya listrik terintegrasi. Dengan fokus pada kualitas produk, pelayanan profesional, dan kemitraan jangka panjang, kami hadir untuk mendukung kebutuhan kelistrikan berbagai sektor usaha di seluruh Indonesia.',
        mainImage: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&fm=webp&w=800&q=80'
      },
      testimonials: [
        {
          id: 'TESTI-01',
          name: 'Ir. Budi Prasetyo',
          role: 'Head of Infrastructure, PT. Daya Pustaka Indonesia',
          avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&fm=webp&w=120&q=80',
          quote: 'Pengadaan unit UPS Ablerex 120kVA modular dan stabilizer 3-fasa dari PT Nusantara Puncak Perkasa berjalan sangat transparan. Surat jalan, kartu stok, dan dokumen uji fungsi lengkap tanpa kendala.'
        },
        {
          id: 'TESTI-02',
          name: 'Dewi Lestari, S.T.',
          role: 'Procurement Manager, PT. Jasnita Telekomindo',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&fm=webp&w=120&q=80',
          quote: 'Kebutuhan otonomi baterai RITAR dan BSB Deep Cycle untuk sistem telekomunikasi kami terpenuhi dengan presisi. Respon tim teknis sangat sigap saat komisioning di lokasi lapangan.'
        },
        {
          id: 'TESTI-03',
          name: 'Hendra Kusuma',
          role: 'Plant Engineering Lead, PT. The Master Steel Mfc',
          avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&fm=webp&w=120&q=80',
          quote: 'Integrasi sistem proteksi daya industri dan cadangan baterai kapasitas besar menghasilkan keandalan beban operasional fasilitas pabrik baja kami secara konsisten tanpa downtime.'
        }
      ],
      contact: {
        waNumber: '6287762994844',
        waDisplay: '0877-6299-4844',
        waDefaultText: 'Halo PT Nusantara Puncak Perkasa, saya ingin konsultasi pengadaan solusi daya.',
        email: 'nusantarapuncakperkasa@gmail.com',
        address: 'Jl. Flamboyan Raya, Pondok Timur Indah Blok F No. RT.006/007, Mustikasari, Mustika Jaya, Bekasi',
        mapsUrl: 'https://maps.google.com/?q=Jl.+Flamboyan+Raya+Pondok+Timur+Indah+Bekasi',
        dockTitle: 'Kantor Pusat PT NPP',
        dockSub: 'Pondok Timur Indah, Bekasi'
      },
      products: buildDefaultProductsFromWindow()
    };
  }

  function normalizeWaDigits(raw) {
    var digits = String(raw || '').replace(/[^0-9]/g, '');
    if (!digits) return '6287762994844';
    if (digits.indexOf('0') === 0) return '62' + digits.slice(1);
    return digits;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadCmsData() {
    var def = createDefaultCmsData();
    try {
      var raw = localStorage.getItem(CMS_STORAGE_KEY);
      if (!raw) return def;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      return {
        version: parsed.version || def.version,
        updatedAt: parsed.updatedAt || '',
        hero: Object.assign({}, def.hero, parsed.hero || {}),
        stats: Array.isArray(parsed.stats) && parsed.stats.length ? parsed.stats : def.stats,
        about: Object.assign({}, def.about, parsed.about || {}),
        testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials : def.testimonials,
        contact: Object.assign({}, def.contact, parsed.contact || {}),
        products: Array.isArray(parsed.products) ? parsed.products : def.products
      };
    } catch (err) {
      return def;
    }
  }

  function saveCmsData(data) {
    try {
      data.updatedAt = new Date().toISOString();
      localStorage.setItem(CMS_STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (err) {
      return false;
    }
  }

  function resetCmsData() {
    try {
      localStorage.removeItem(CMS_STORAGE_KEY);
    } catch (err) {}
    return createDefaultCmsData();
  }

  window.NPP_CMS_STORE = {
    STORAGE_KEY: CMS_STORAGE_KEY,
    createDefault: createDefaultCmsData,
    load: loadCmsData,
    save: saveCmsData,
    reset: resetCmsData,
    normalizeWaDigits: normalizeWaDigits
  };

  function toPublicProductMap(cmsProducts) {
    var map = {};
    (cmsProducts || []).forEach(function (p) {
      if (p.visible === false) return;
      map[p.id] = {
        id: isNaN(Number(p.id)) ? p.id : Number(p.id),
        sku: p.sku || '',
        category: p.category || 'Battery',
        name: p.name || '',
        subtitle: p.subtitle || '',
        price: p.price || 'Hubungi Sales',
        priceNote: p.priceNote || 'Penawaran Formal B2B',
        discount: p.badge || 'NPP',
        rating: p.rating || '5.0',
        reviewsCount: Number(p.reviewsCount) || 35,
        badge: p.detailBadge || p.badge || 'Ready Stock',
        image: p.image || 'assets/product/RITAR.webp',
        gallery: Array.isArray(p.gallery) && p.gallery.length ? p.gallery : [p.image || 'assets/product/RITAR.webp'],
        unitOverview: Array.isArray(p.unitOverview) && p.unitOverview.length ? p.unitOverview : [
          'Didistribusikan resmi oleh PT Nusantara Puncak Perkasa',
          'Dukungan garansi resmi & purna jual teknis B2B'
        ],
        description: p.description || '',
        keyMetrics: [
          { label: p.metric1Label || 'Tegangan / Kapasitas', value: p.metric1Value || '-', sub: p.metric1Sub || '' },
          { label: p.metric2Label || 'Efisiensi / Siklus', value: p.metric2Value || '-', sub: p.metric2Sub || '' },
          { label: p.metric3Label || 'Garansi', value: p.metric3Value || 'Resmi NPP', sub: p.metric3Sub || '' },
          { label: p.metric4Label || 'Aplikasi', value: p.metric4Value || 'Industri B2B', sub: p.metric4Sub || '' }
        ],
        modCategories: Array.isArray(p.modCategories) ? p.modCategories : [],
        specs: p.specs || { engine: [], chassis: [], dimensions: [] }
      };
    });
    return map;
  }

  function applyPublicCmsOverrides() {
    var raw = null;
    try {
      raw = localStorage.getItem(CMS_STORAGE_KEY);
    } catch (e) {}
    if (!raw) return;

    var cms = loadCmsData();

    // 1. Sinkronisasi window.NPP_PRODUCTS & Katalog Kartu di index.html
    var visibleProducts = (cms.products || []).filter(function (p) { return p.visible !== false; });
    if (visibleProducts.length > 0 || (cms.products && cms.products.length > 0)) {
      window.NPP_PRODUCTS = toPublicProductMap(cms.products);

      var catalogGrid = document.getElementById('catalogGrid');
      if (catalogGrid) {
        if (visibleProducts.length === 0) {
          catalogGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;padding:24px;">Belum ada produk yang ditayangkan.</p>';
        } else {
          catalogGrid.innerHTML = visibleProducts.map(function (p) {
            return (
              '<article class="catalog-card" data-prod-id="' + escapeHtml(p.id) + '" data-prod-cat="' + escapeHtml(p.category || 'Battery') + '">' +
              '  <span class="catalog-badge">' + escapeHtml(p.badge || p.category) + '</span>' +
              '  <button type="button" class="catalog-wishlist-btn" aria-label="Wishlist">' +
              '    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
              '      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />' +
              '    </svg>' +
              '  </button>' +
              '  <img src="' + escapeHtml(p.image || 'assets/product/RITAR.webp') + '" alt="' + escapeHtml(p.name) + '" class="catalog-card-img" />' +
              '  <div class="catalog-card-overlay">' +
              '    <div>' +
              '      <h4 class="catalog-card-title">' + escapeHtml(p.name) + '</h4>' +
              '      <span class="catalog-card-price">' + escapeHtml(p.price || 'Hubungi Sales') + '</span>' +
              '    </div>' +
              '    <a href="#detail-' + escapeHtml(p.id) + '" class="catalog-card-action" aria-label="View ' + escapeHtml(p.name) + ' details">' +
              '      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
              '        <path d="M7 17 17 7" />' +
              '        <path d="M7 7h10v10" />' +
              '      </svg>' +
              '    </a>' +
              '  </div>' +
              '</article>'
            );
          }).join('');
        }
      }

      // Sinkronisasi Kategori Tabs sebelum inline script memasang listener
      var tabsWrap = document.querySelector('.catalog-tabs');
      if (tabsWrap) {
        var cats = {};
        visibleProducts.forEach(function (p) { if (p.category) cats[p.category] = true; });
        var catKeys = Object.keys(cats);
        tabsWrap.innerHTML =
          '<button type="button" class="catalog-tab-btn catalog-tab-active" data-cat="Semua">Semua</button>' +
          catKeys.map(function (c) {
            return '<button type="button" class="catalog-tab-btn" data-cat="' + escapeHtml(c) + '">' + escapeHtml(c) + '</button>';
          }).join('');
      }
    }

    // 2. Hero Section
    var h = cms.hero;
    if (h) {
      var heroTitle = document.querySelector('.hero-title');
      if (heroTitle) {
        heroTitle.innerHTML =
          escapeHtml(h.titleLine1) + ' <strong class="hero-title-strong">' + escapeHtml(h.titleHighlight) + '</strong><br />' +
          escapeHtml(h.titleLine2);
      }
      var heroSub = document.querySelector('.hero-subtitle');
      if (heroSub && h.subtitle) heroSub.textContent = h.subtitle;
      var heroMainImg = document.querySelector('.hero-main-img');
      if (heroMainImg && h.mainImage) heroMainImg.src = h.mainImage;
      var heroSideImg = document.querySelector('.hero-side-photo-img');
      if (heroSideImg && h.sideImage) heroSideImg.src = h.sideImage;
      var rTitle = document.querySelector('.hero-rating-title');
      if (rTitle && h.ratingTitle) rTitle.textContent = h.ratingTitle;
      var rSub = document.querySelector('.hero-rating-sub');
      if (rSub && h.ratingSub) {
        var svgEl = rSub.querySelector('svg');
        var svgHtml = svgEl ? svgEl.outerHTML : '';
        rSub.innerHTML = svgHtml + ' ' + escapeHtml(h.ratingSub);
      }

      var hlCards = document.querySelectorAll('.hero-highlight-card');
      if (hlCards[0]) {
        var t1 = hlCards[0].querySelector('.hero-highlight-title');
        var m1 = hlCards[0].querySelector('.hero-highlight-meta span');
        var i1 = hlCards[0].querySelector('.hero-highlight-img');
        if (t1 && h.highlight1Title) t1.textContent = h.highlight1Title;
        if (m1 && h.highlight1Meta) m1.textContent = h.highlight1Meta;
        if (i1 && h.highlight1Img) i1.src = h.highlight1Img;
      }
      if (hlCards[1]) {
        var t2 = hlCards[1].querySelector('.hero-highlight-title');
        var m2 = hlCards[1].querySelector('.hero-highlight-meta span');
        var i2 = hlCards[1].querySelector('.hero-highlight-img');
        if (t2 && h.highlight2Title) t2.textContent = h.highlight2Title;
        if (m2 && h.highlight2Meta) m2.textContent = h.highlight2Meta;
        if (i2 && h.highlight2Img) i2.src = h.highlight2Img;
      }
    }

    // 3. Stats Strip
    if (Array.isArray(cms.stats)) {
      var statItems = document.querySelectorAll('.stats-section .stats-item');
      cms.stats.forEach(function (st, idx) {
        if (!statItems[idx]) return;
        var numEl = statItems[idx].querySelector('.stats-number');
        var descEl = statItems[idx].querySelector('.stats-desc');
        if (numEl && st.number) numEl.textContent = st.number;
        if (descEl && st.desc) descEl.textContent = st.desc;
      });
    }

    // 4. About Section
    if (cms.about) {
      var abHead = document.querySelector('#about .section-heading');
      var abDesc = document.querySelector('#about .about-desc');
      var abImg = document.querySelector('#about .about-main-img');
      if (abHead && cms.about.heading) abHead.textContent = cms.about.heading;
      if (abDesc && cms.about.desc) abDesc.textContent = cms.about.desc;
      if (abImg && cms.about.mainImage) abImg.src = cms.about.mainImage;
    }

    // 5. Testimonials Section
    var tGrid = document.getElementById('testimonialSlider');
    if (tGrid && Array.isArray(cms.testimonials) && cms.testimonials.length > 0) {
      tGrid.innerHTML = cms.testimonials.map(function (t) {
        return (
          '<article class="testimonial-card">' +
          '  <div class="testimonial-avatar-cutout">' +
          '    <svg class="cutout-alt-svg cutout-alt-tl" viewBox="0 -2 26 26" fill="currentColor" shape-rendering="geometricPrecision"><path d="M26 -2 L0 -2 L0 0 A24 24 0 0 1 24 24 L26 24 Z" /></svg>' +
          '    <svg class="cutout-alt-svg cutout-alt-br" viewBox="0 -2 26 26" fill="currentColor" shape-rendering="geometricPrecision"><path d="M26 -2 L0 -2 L0 0 A24 24 0 0 1 24 24 L26 24 Z" /></svg>' +
          '    <img src="' + escapeHtml(t.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&fm=webp&w=120&q=80') + '" alt="' + escapeHtml(t.name) + '" />' +
          '  </div>' +
          '  <svg class="quote-icon" width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" /></svg>' +
          '  <p class="testimonial-text">' + escapeHtml(t.quote) + '</p>' +
          '  <div class="testimonial-author">' +
          '    <span class="author-name">' + escapeHtml(t.name) + '</span>' +
          '    <span class="author-role">' + escapeHtml(t.role) + '</span>' +
          '  </div>' +
          '</article>'
        );
      }).join('');
    }

    // 6. Contact & WhatsApp Links
    if (cms.contact) {
      var c = cms.contact;
      var waDigits = normalizeWaDigits(c.waNumber);
      window.NPP_CMS_WA_DIGITS = waDigits;
      var waLinkEl = document.querySelector('#contact a[href*="wa.me"]');
      if (waLinkEl) {
        waLinkEl.href = 'https://wa.me/' + waDigits;
        if (c.waDisplay) waLinkEl.textContent = c.waDisplay;
      }
      var mailEl = document.querySelector('#contact a[href^="mailto:"]');
      if (mailEl && c.email) {
        mailEl.href = 'mailto:' + c.email;
        mailEl.textContent = c.email;
      }
      var contactRows = document.querySelectorAll('#contact .contact-simple-row');
      if (contactRows[2]) {
        var addrEl = contactRows[2].querySelector('.contact-simple-val');
        if (addrEl && c.address) addrEl.textContent = c.address;
      }
      var waPrimaryBtn = document.querySelector('#contact .btn-contact-primary');
      if (waPrimaryBtn) {
        waPrimaryBtn.href = 'https://wa.me/' + waDigits + '?text=' + encodeURIComponent(c.waDefaultText || 'Halo PT NPP');
      }
      var mapsBtn = document.querySelector('#contact .btn-contact-secondary');
      if (mapsBtn && c.mapsUrl) mapsBtn.href = c.mapsUrl;

      var dockTitle = document.querySelector('.contact-map-dock-title');
      var dockSub = document.querySelector('.contact-map-dock-sub');
      var dockBtn = document.querySelector('.contact-map-dock-btn');
      if (dockTitle && c.dockTitle) dockTitle.textContent = c.dockTitle;
      if (dockSub && c.dockSub) dockSub.textContent = c.dockSub;
      if (dockBtn && c.mapsUrl) dockBtn.href = c.mapsUrl;

      // Update footer email / phone if present
      document.querySelectorAll('footer a[href*="wa.me"]').forEach(function (a) {
        a.href = 'https://wa.me/' + waDigits;
        if (c.waDisplay && a.textContent.trim().length > 0 && /08|\+62/.test(a.textContent)) {
          a.textContent = c.waDisplay;
        }
      });
      document.querySelectorAll('footer a[href^="mailto:"]').forEach(function (a) {
        if (c.email) {
          a.href = 'mailto:' + c.email;
          a.textContent = c.email;
        }
      });
    }
  }

  // Jalankan sinkronisasi segera jika berada di halaman publik yang DOM-nya sudah terparsing
  if (
    document.readyState !== 'loading' ||
    document.getElementById('catalogGrid') ||
    document.querySelector('.hero-title') ||
    document.getElementById('detailTitle')
  ) {
    applyPublicCmsOverrides();
  } else {
    document.addEventListener('DOMContentLoaded', applyPublicCmsOverrides);
  }
})();
