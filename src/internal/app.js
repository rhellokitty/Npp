/**
 * ============================================================================
 * PT NUSANTARA PUNCAK PERKASA — CORE ERP ENGINE (NPP HLD 001)
 * File: src/internal/app.js
 * Stack: Pure Vanilla JavaScript (ES6+), Zero External Framework
 * Cakupan:
 *   1. Database Mockup Terpusat (window.NPP_ERP_DATA) + Persistence localStorage
 *   2. RoleManager (RBAC 6 Peran, Proteksi Harga/HPP untuk Gudang, Otorisasi Approver)
 *   3. TableEngine (Live Search, Multi-Filter, Page Size, Clean Pagination)
 *   4. Dashboard Controller (KPI, 5 Dimensi Status PO, 5 Saldo Stok, Quick Approval)
 * ============================================================================
 */

(function () {
  'use strict';

  var STORAGE_KEY_SESSION = 'npp_portal_session';
  var STORAGE_KEY_DB = 'npp_erp_db_v1';
  var STORAGE_KEY_THEME = 'npp_erp_theme';

  // Terapkan tema tersimpan secara sinkron sebelum render untuk mencegah flash terang
  try {
    var initialTheme = localStorage.getItem(STORAGE_KEY_THEME);
    if (initialTheme === 'dark' || initialTheme === 'light') {
      document.documentElement.setAttribute('data-theme', initialTheme);
    }
  } catch (e) {}

  /* ==========================================================================
     1. DEFINISI 3 PERAN PENGGUNA (RBAC TERSTRUKTUR & CLEAN)
     ========================================================================== */
  var ROLE_CONFIG = {
    'Super Admin': {
      code: 'Super Admin',
      display: 'Super Admin',
      shortLabel: 'Super Admin',
      email: 'admin@nusantarapuncakperkasa.co.id',
      userName: 'Raja Daffa',
      canViewPrice: true,
      canViewHPP: true,
      canApprove: true,
      canAccessBilling: true,
      canManageRoles: true,
      bannerTitle: 'Akses Penuh Sistem Operasional (Super Admin)',
      bannerDesc: 'Otoritas tertinggi: Otorisasi approval transaksi besar, konfigurasi master data, akses finansial & HPP, serta pengawasan audit trail.',
      restrictionText: 'Otoritas Tertinggi • Full Access'
    },
    'Operasional': {
      code: 'Operasional',
      display: 'Operasional & Gudang',
      shortLabel: 'Operasional',
      email: 'operasional@nusantarapuncakperkasa.co.id',
      userName: 'Tim Operasional & Logistik',
      canViewPrice: true,
      canViewHPP: true,
      canApprove: false,
      canAccessBilling: false,
      canManageRoles: false,
      bannerTitle: 'Peran Aktif: Operasional, Pengadaan & Logistik',
      bannerDesc: 'Fokus alur barang: Pencatatan PO pelanggan, penerbitan PO pengadaan supplier, kontrol 5 saldo stok gudang, uji QC, dan pengiriman armada logistik.',
      restrictionText: 'Alur Barang & Pengadaan • Otorisasi Transaksi oleh Super Admin'
    },
    'Finance': {
      code: 'Finance',
      display: 'Finance & Invoice',
      shortLabel: 'Finance',
      email: 'finance@nusantarapuncakperkasa.co.id',
      userName: 'Siti Rahmawati',
      canViewPrice: true,
      canViewHPP: true,
      canApprove: false,
      canAccessBilling: true,
      canManageRoles: false,
      bannerTitle: 'Peran Aktif: Keuangan, Penagihan & Arus Kas',
      bannerDesc: 'Fokus alur kas: Penerbitan invoice penjualan resmi (DP, Termin, Pelunasan + PPN 11%), rekonsiliasi transfer bank BCA/Mandiri, pencatatan OPX & Income, dan monitoring piutang.',
      restrictionText: 'Akses Finansial & Penagihan • Alur Kas Perusahaan'
    }
  };

  // Alias kompatibilitas mundur untuk sesi lama
  ROLE_CONFIG['Administrator'] = ROLE_CONFIG['Super Admin'];
  ROLE_CONFIG['Pimpinan / Approver'] = ROLE_CONFIG['Super Admin'];
  ROLE_CONFIG['Sales / Operasional'] = ROLE_CONFIG['Operasional'];
  ROLE_CONFIG['Purchasing'] = ROLE_CONFIG['Operasional'];
  ROLE_CONFIG['Gudang'] = ROLE_CONFIG['Operasional'];

  /* ==========================================================================
     2. DATABASE DUMMY B2B AWAL (REALISTIS & KONSISTEN DENGAN PDF HLD 001)
     ========================================================================== */
  function createInitialDatabase() {
    return {
      meta: {
        version: '2.0.0-CR28NOV',
        company: 'PT Nusantara Puncak Perkasa',
        npwp: '02.918.445.7-432.000',
        address: 'Jl. Flamboyan Raya, Pondok Timur Indah, Bekasi 17115',
        bankAccounts: [
          { bank: 'Bank Central Asia (BCA)', accountNo: '521-098-7741', accountName: 'PT Nusantara Puncak Perkasa', branch: 'KCU Bekasi' },
          { bank: 'Bank Mandiri', accountNo: '156-00-0988234-5', accountName: 'PT Nusantara Puncak Perkasa', branch: 'KCP Bekasi Juanda' }
        ]
      },

      /* --- MANAJEMEN KATEGORI & SUB-KATEGORI PRODUK DINAMIS --- */
      categories: [
        { id: 'CAT-01', name: 'Battery', subCategories: ['VRLA AGM', 'Deep Cycle', 'Front Terminal Telecom', 'OPzV Tubular Gel', 'LiFePO4 Rack'] },
        { id: 'CAT-02', name: 'Solar Panel', subCategories: ['Monocrystalline Half-Cut', 'Bifacial Industrial', 'Polycrystalline Utility'] },
        { id: 'CAT-03', name: 'Inverter', subCategories: ['Hybrid Solar Inverter', 'On-Grid 3-Phase', 'Off-Grid Pure Sine Wave'] },
        { id: 'CAT-04', name: 'Genset', subCategories: ['Silent Diesel 10-100 kVA', 'Open Type Heavy Duty', 'ATS / AMF Panel'] },
        { id: 'CAT-05', name: 'Stabilizer', subCategories: ['Servo 1-Phase', 'Servo 3-Phase Industrial', 'Isolation Transformer'] },
        { id: 'CAT-06', name: 'UPS', subCategories: ['Online 1-Phase Rack/Tower', 'Online 3-Phase Modular', 'Line Interactive'] }
      ],

      /* --- MASTER PELANGGAN (6 KLIEN B2B RESMI) --- */
      customers: [
        {
          id: 'CUST-001',
          name: 'PT. Daya Pustaka Indonesia',
          npwp: '01.345.678.9-012.000',
          sector: 'Data Center & Penerbitan Digital',
          pic: 'Bpk. Hendra Wijaya',
          rolePic: 'Infrastructure Manager',
          phone: '021-4608821',
          email: 'procurement@dayapustaka.co.id',
          paymentTerm: 'NET 30',
          creditLimit: 750000000,
          address: 'Kawasan Industri Pulogadung Blok J-14, Jakarta Timur',
          status: 'Aktif'
        },
        {
          id: 'CUST-002',
          name: 'PT. Jasnita Telekomindo Tbk',
          npwp: '01.882.441.2-054.000',
          sector: 'Telekomunikasi & Jaringan Fiber',
          pic: 'Bpk. Reza Pratama',
          rolePic: 'VP Network Core & Power',
          phone: '021-3914450',
          email: 'supplychain@jasnita.co.id',
          paymentTerm: 'NET 45',
          creditLimit: 1500000000,
          address: 'Gedung E-Trade Lt. 12, Jl. KH Wahid Hasyim No. 55, Jakarta Pusat',
          status: 'Aktif'
        },
        {
          id: 'CUST-003',
          name: 'PT. The Master Steel Mfc',
          npwp: '01.112.908.4-007.000',
          sector: 'Industri Peleburan Baja Berat',
          pic: 'Ir. Bambang Suryono',
          rolePic: 'Chief Electrical Engineer',
          phone: '021-4602755',
          email: 'purchasing.plant@mastersteel.co.id',
          paymentTerm: 'DP 30% + Pelunasan',
          creditLimit: 2000000000,
          address: 'Jl. Raya Bekasi KM 21, Pulogadung, Jakarta Timur',
          status: 'Aktif'
        },
        {
          id: 'CUST-004',
          name: 'PT. Sumber Abadi Indonesia',
          npwp: '02.419.553.1-403.000',
          sector: 'Manufaktur Otomotif & Komponen',
          pic: 'Ibu Ratna Kusuma',
          rolePic: 'Procurement Lead',
          phone: '021-8935512',
          email: 'ratna.procurement@sumberabadi.co.id',
          paymentTerm: 'NET 14',
          creditLimit: 500000000,
          address: 'Kawasan Industri Jababeka II Blok C-8, Cikarang, Bekasi',
          status: 'Aktif'
        },
        {
          id: 'CUST-005',
          name: 'PT. Indovicker Furnitama',
          npwp: '01.674.332.8-412.000',
          sector: 'Manufaktur Ekspor & Fasilitas Pabrik',
          pic: 'Bpk. Antonius Halim',
          rolePic: 'Facility & Utility Head',
          phone: '021-5901188',
          email: 'utility.buyer@indovicker.co.id',
          paymentTerm: 'NET 30',
          creditLimit: 600000000,
          address: 'Kawasan Industri Jatake Jl. Industri Raya III, Tangerang',
          status: 'Aktif'
        },
        {
          id: 'CUST-006',
          name: 'PT. Bizzy Commerce Indonesia',
          npwp: '03.298.771.5-021.000',
          sector: 'B2B Supply Chain & Fulfillment Hub',
          pic: 'Bpk. Dimas Anggara',
          rolePic: 'Enterprise Supply Chain Lead',
          phone: '021-29407700',
          email: 'vendor.management@bizzy.co.id',
          paymentTerm: 'NET 30',
          creditLimit: 1200000000,
          address: 'Sovereign Plaza Lt. 16, Jl. TB Simatupang Kav. 36, Jakarta Selatan',
          status: 'Aktif'
        }
      ],

      /* --- MASTER SUPPLIER / PRINSIPAL --- */
      suppliers: [
        {
          id: 'SUP-001',
          name: 'Ritar Power International Ltd',
          category: 'Baterai RITAR (VRLA & Deep Cycle)',
          pic: 'Mr. Kevin Zhang / PT Ritar Indo Distribusi',
          phone: '021-65831100',
          email: 'order.id@ritarpower.com',
          leadTimeDays: 14,
          paymentTerm: 'T/T 30 Days',
          origin: 'Shenzhen / Gudang Bonded Tanjung Priok',
          status: 'Prinsipal Resmi'
        },
        {
          id: 'SUP-002',
          name: 'BSB Power Co., Ltd',
          category: 'Baterai BSB (Telecom Front Terminal & OPzV)',
          pic: 'Ms. Linda Chen / Divisi B2B Asia Tenggara',
          phone: '021-65409988',
          email: 'sea.sales@bsbpower.com',
          leadTimeDays: 21,
          paymentTerm: 'L/C 45 Days',
          origin: 'Shenzhen / Hub Logistik Marunda',
          status: 'Prinsipal Resmi'
        },
        {
          id: 'SUP-003',
          name: 'Ablerex Electronics Co., Ltd',
          category: 'UPS Ablerex (Online 1-Phase & 3-Phase)',
          pic: 'Ir. Hendro Wibowo (Country Channel Manager)',
          phone: '021-56982210',
          email: 'id.partner@ablerex.com.tw',
          leadTimeDays: 10,
          paymentTerm: 'NET 30',
          origin: 'Taipei / Hub Pergudangan Sunter',
          status: 'Prinsipal Resmi'
        },
        {
          id: 'SUP-004',
          name: 'PT. Matsuyama Power Stabilizer Nusantara',
          category: 'Stabilizer AVR & Trafo Isolasi Industri',
          pic: 'Bpk. Wahyu Hidayat',
          phone: '021-88904411',
          email: 'sales.project@matsuyamapower.co.id',
          leadTimeDays: 7,
          paymentTerm: 'NET 14',
          origin: 'Kawasan Industri Bekasi Fajar',
          status: 'Mitra Pabrikan'
        },
        {
          id: 'SUP-005',
          name: 'PT. Surya Energi Inverterindo',
          category: 'Inverter Hybrid & Solar Panel Tier-1',
          pic: 'Bpk. Fajar Nugroho',
          phone: '021-22548890',
          email: 'b2b@suryaenergi-inv.co.id',
          leadTimeDays: 7,
          paymentTerm: 'DP 50% + Pelunasan',
          origin: 'Pergudangan Bandara Mas, Tangerang',
          status: 'Mitra Pabrikan'
        }
      ],

      /* --- MASTER LOKASI RAK GUDang --- */
      racks: [
        { code: 'RAK-A01', zone: 'Zona A (Lantai 1 Heavy Duty)', category: 'Baterai RITAR VRLA 12V', capacity: '200 Unit', tempSpec: '20°C - 25°C Dry', pic: 'Budi Santoso' },
        { code: 'RAK-A02', zone: 'Zona A (Lantai 1 Telecom Bay)', category: 'Baterai BSB Front Terminal & OPzV', capacity: '180 Unit/Cell', tempSpec: '18°C - 24°C AC', pic: 'Budi Santoso' },
        { code: 'RAK-B01', zone: 'Zona B (Ruang Presisi Elektron)', category: 'UPS Ablerex 1-10 kVA Rack/Tower', capacity: '50 Unit', tempSpec: '22°C Controlled Humidity', pic: 'Rudi Hermawan' },
        { code: 'RAK-B02', zone: 'Zona B (Heavy Power Bay)', category: 'UPS Ablerex 3-Phase 20-100 kVA', capacity: '20 Unit', tempSpec: '22°C Dust-Free', pic: 'Rudi Hermawan' },
        { code: 'RAK-C01', zone: 'Zona C (Bay Mekanikal & Trafo)', category: 'Servo Stabilizer & Isolation Transformer', capacity: '35 Unit', tempSpec: 'Ambient Terlindung', pic: 'Agus Setiawan' },
        { code: 'RAK-D01', zone: 'Zona D (Mezzanine Energi Surya)', category: 'Inverter Hybrid & Panel Surya 550Wp', capacity: '150 Panel / 30 Inv', tempSpec: 'Dry Ventilated', pic: 'Agus Setiawan' },
        { code: 'RAK-QC', zone: 'Area Karantina & Inspeksi QC', category: 'Stok Tertahan / Menunggu Uji Beban', capacity: '40 Unit', tempSpec: 'Isolated Test Bench', pic: 'Tim QC Teknik' }
      ],

      /* --- MASTER SKU & 5 SALDO STOK GUDANG ---
         Rumus Invarian:
         layak = fisik - tertahan
         tersedia = layak - reservasi
      */
      inventory: [
        {
          sku: 'SKU-RTR-12100',
          name: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)',
          category: 'Battery',
          subCategory: 'VRLA AGM',
          brand: 'RITAR',
          unit: 'Unit',
          rack: 'RAK-A01',
          voltageVolt: 12,
          capacityAh: 100,
          powerKva: 1.2,
          dimLength: 330,
          dimWidth: 171,
          dimHeight: 215,
          warrantyMonths: 12,
          yearBatchCode: '2026-B11',
          hpp: 2450000,
          sellPrice: 3150000,
          fisik: 64,
          tertahan: 2,
          layak: 62,
          reservasi: 24,
          tersedia: 38,
          minStok: 20,
          supplierId: 'SUP-001',
          lastAudit: '2026-11-05'
        },
        {
          sku: 'SKU-RTR-12200',
          name: 'Baterai RITAR RA12-200 (12V 200Ah Deep Cycle)',
          category: 'Battery',
          subCategory: 'Deep Cycle',
          brand: 'RITAR',
          unit: 'Unit',
          rack: 'RAK-A01',
          voltageVolt: 12,
          capacityAh: 200,
          powerKva: 2.4,
          dimLength: 522,
          dimWidth: 240,
          dimHeight: 218,
          warrantyMonths: 12,
          yearBatchCode: '2026-B11',
          hpp: 4650000,
          sellPrice: 5850000,
          fisik: 22,
          tertahan: 2,
          layak: 20,
          reservasi: 16,
          tersedia: 4,
          minStok: 12,
          supplierId: 'SUP-001',
          lastAudit: '2026-11-05'
        },
        {
          sku: 'SKU-BSB-FT150',
          name: 'Baterai BSB FT12-150 (12V 150Ah Front Terminal Telecom)',
          category: 'Battery',
          subCategory: 'Front Terminal Telecom',
          brand: 'BSB',
          unit: 'Unit',
          rack: 'RAK-A02',
          voltageVolt: 12,
          capacityAh: 150,
          powerKva: 1.8,
          dimLength: 551,
          dimWidth: 110,
          dimHeight: 288,
          warrantyMonths: 24,
          yearBatchCode: '2026-B10',
          hpp: 3900000,
          sellPrice: 4950000,
          fisik: 40,
          tertahan: 0,
          layak: 40,
          reservasi: 32,
          tersedia: 8,
          minStok: 16,
          supplierId: 'SUP-002',
          lastAudit: '2026-11-04'
        },
        {
          sku: 'SKU-BSB-OPZV500',
          name: 'Baterai BSB OPzV 2V 500Ah Tubular Gel Industrial',
          category: 'Battery',
          subCategory: 'OPzV Tubular Gel',
          brand: 'BSB',
          unit: 'Cell',
          rack: 'RAK-A02',
          voltageVolt: 2,
          capacityAh: 500,
          powerKva: 1.0,
          dimLength: 166,
          dimWidth: 206,
          dimHeight: 471,
          warrantyMonths: 36,
          yearBatchCode: '2026-B10',
          hpp: 4200000,
          sellPrice: 5400000,
          fisik: 28,
          tertahan: 4,
          layak: 24,
          reservasi: 24,
          tersedia: 0,
          minStok: 24,
          supplierId: 'SUP-002',
          lastAudit: '2026-11-04'
        },
        {
          sku: 'SKU-ABL-MS3K',
          name: 'UPS Ablerex Mars II MS3000RT (3 kVA / 2.7 kW Online)',
          category: 'UPS',
          subCategory: 'Online 1-Phase Rack/Tower',
          brand: 'Ablerex',
          unit: 'Unit',
          rack: 'RAK-B01',
          voltageVolt: 220,
          capacityAh: 9,
          powerKva: 3,
          dimLength: 440,
          dimWidth: 650,
          dimHeight: 88,
          warrantyMonths: 24,
          yearBatchCode: '2026-U11',
          hpp: 11200000,
          sellPrice: 14500000,
          fisik: 15,
          tertahan: 1,
          layak: 14,
          reservasi: 6,
          tersedia: 8,
          minStok: 5,
          supplierId: 'SUP-003',
          lastAudit: '2026-11-05'
        },
        {
          sku: 'SKU-ABL-MS10K',
          name: 'UPS Ablerex Mars II MS10000RT (10 kVA Online Rack/Tower)',
          category: 'UPS',
          subCategory: 'Online 1-Phase Rack/Tower',
          brand: 'Ablerex',
          unit: 'Unit',
          rack: 'RAK-B01',
          voltageVolt: 220,
          capacityAh: 9,
          powerKva: 10,
          dimLength: 440,
          dimWidth: 680,
          dimHeight: 132,
          warrantyMonths: 24,
          yearBatchCode: '2026-U11',
          hpp: 28500000,
          sellPrice: 36800000,
          fisik: 7,
          tertahan: 0,
          layak: 7,
          reservasi: 5,
          tersedia: 2,
          minStok: 4,
          supplierId: 'SUP-003',
          lastAudit: '2026-11-05'
        },
        {
          sku: 'SKU-ABL-ARS30K',
          name: 'UPS Ablerex Ares 30 kVA 3-Phase Online Transformerless',
          category: 'UPS',
          subCategory: 'Online 3-Phase Modular',
          brand: 'Ablerex',
          unit: 'Unit',
          rack: 'RAK-B02',
          voltageVolt: 380,
          capacityAh: 65,
          powerKva: 30,
          dimLength: 440,
          dimWidth: 850,
          dimHeight: 1200,
          warrantyMonths: 24,
          yearBatchCode: '2026-U10',
          hpp: 86000000,
          sellPrice: 112000000,
          fisik: 3,
          tertahan: 0,
          layak: 3,
          reservasi: 2,
          tersedia: 1,
          minStok: 2,
          supplierId: 'SUP-003',
          lastAudit: '2026-11-03'
        },
        {
          sku: 'SKU-AVR-30KVA',
          name: 'Servo Voltage Stabilizer 3-Phase 30 kVA Heavy Industrial',
          category: 'Stabilizer',
          subCategory: 'Servo 3-Phase Industrial',
          brand: 'Matsuyama-NPP',
          unit: 'Unit',
          rack: 'RAK-C01',
          voltageVolt: 380,
          capacityAh: 45,
          powerKva: 30,
          dimLength: 520,
          dimWidth: 640,
          dimHeight: 1150,
          warrantyMonths: 12,
          yearBatchCode: '2026-S11',
          hpp: 24000000,
          sellPrice: 31500000,
          fisik: 9,
          tertahan: 1,
          layak: 8,
          reservasi: 3,
          tersedia: 5,
          minStok: 3,
          supplierId: 'SUP-004',
          lastAudit: '2026-11-02'
        },
        {
          sku: 'SKU-INV-10KW',
          name: 'Hybrid Solar Inverter 10 kW 48V Pure Sine Wave Industrial',
          category: 'Inverter',
          subCategory: 'Hybrid Solar Inverter',
          brand: 'NPP SolarCore',
          unit: 'Unit',
          rack: 'RAK-D01',
          voltageVolt: 48,
          capacityAh: 200,
          powerKva: 10,
          dimLength: 460,
          dimWidth: 620,
          dimHeight: 210,
          warrantyMonths: 24,
          yearBatchCode: '2026-I11',
          hpp: 21500000,
          sellPrice: 28000000,
          fisik: 11,
          tertahan: 0,
          layak: 11,
          reservasi: 4,
          tersedia: 7,
          minStok: 4,
          supplierId: 'SUP-005',
          lastAudit: '2026-11-01'
        },
        {
          sku: 'SKU-SLR-550W',
          name: 'Solar Panel Monocrystalline 550Wp Half-Cut Tier-1',
          category: 'Solar Panel',
          subCategory: 'Monocrystalline Half-Cut',
          brand: 'NPP SolarCore',
          unit: 'Panel',
          rack: 'RAK-D01',
          voltageVolt: 49,
          capacityAh: 13,
          powerKva: 0.55,
          dimLength: 2278,
          dimWidth: 1134,
          dimHeight: 35,
          warrantyMonths: 60,
          yearBatchCode: '2026-P11',
          hpp: 1950000,
          sellPrice: 2650000,
          fisik: 85,
          tertahan: 3,
          layak: 82,
          reservasi: 30,
          tersedia: 52,
          minStok: 30,
          supplierId: 'SUP-005',
          lastAudit: '2026-11-01'
        }
      ],

      /* --- RIWAYAT PENAMBAHAN STOK LANGSUNG DARI MASTER PRODUK --- */
      stockPurchases: [
        {
          id: 'STK-202611-0002',
          date: '2026-11-05',
          sku: 'SKU-RTR-12100',
          skuName: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)',
          qty: 20,
          supplierName: 'Ritar Power International Ltd',
          buyPrice: 2450000,
          yearBatchCode: '2026-B11',
          notes: 'Pembelian buffer stok Q4 langsung via Master Produk',
          officer: 'Raja Daffa'
        },
        {
          id: 'STK-202611-0001',
          date: '2026-11-02',
          sku: 'SKU-ABL-MS10K',
          skuName: 'UPS Ablerex Mars II MS10000RT (10 kVA Online Rack/Tower)',
          qty: 4,
          supplierName: 'Ablerex Electronics Co., Ltd',
          buyPrice: 28500000,
          yearBatchCode: '2026-U11',
          notes: 'Restock proyek ekspansi rack DC Pulogadung',
          officer: 'Tim Operasional & Logistik'
        }
      ],

      /* --- DAFTAR PO PELANGGAN (SO-YYYYMM-XXXX) DENGAN 5 DIMENSI STATUS INDEPENDEN --- */
      orders: [
        {
          id: 'SO-202611-0012',
          clientPoNumber: 'PO/JASTEL/XI/2026/089',
          customerId: 'CUST-002',
          customerName: 'PT. Jasnita Telekomindo Tbk',
          orderDate: '2026-11-06',
          deliveryTarget: '2026-11-14',
          paymentTerm: 'NET 45',
          poFileName: 'PO-Jasnita-089-Signed.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-BSB-FT150', name: 'Baterai BSB FT12-150 (12V 150Ah Front Terminal Telecom)', qty: 16, unit: 'Unit', price: 4950000 },
            { sku: 'SKU-ABL-MS10K', name: 'UPS Ablerex Mars II MS10000RT (10 kVA Online Rack/Tower)', qty: 2, unit: 'Unit', price: 36800000 }
          ],
          dpp: 152800000,
          ppn: 16808000,
          total: 169608000,
          statusOrder: 'Dikonfirmasi',
          statusApproval: 'Menunggu Persetujuan',
          statusPemenuhan: 'Stok Direservasi',
          statusPengiriman: 'Belum Dikirim',
          statusPenagihan: 'Belum Ditagih',
          notes: 'Backup power POP Core Fiber Jakarta Pusat. Menunggu otorisasi Direktur karena nilai > Rp 150 Juta.'
        },
        {
          id: 'SO-202611-0011',
          clientPoNumber: 'PO-MSTEEL/ELC/2026/412',
          customerId: 'CUST-003',
          customerName: 'PT. The Master Steel Mfc',
          orderDate: '2026-11-05',
          deliveryTarget: '2026-11-18',
          paymentTerm: 'DP 30% + Pelunasan',
          poFileName: 'PO-MasterSteel-412-Stempel.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-ABL-ARS30K', name: 'UPS Ablerex Ares 30 kVA 3-Phase Online Transformerless', qty: 2, unit: 'Unit', price: 112000000 },
            { sku: 'SKU-BSB-OPZV500', name: 'Baterai BSB OPzV 2V 500Ah Tubular Gel Industrial', qty: 24, unit: 'Cell', price: 5400000 }
          ],
          dpp: 353600000,
          ppn: 38896000,
          total: 392496000,
          statusOrder: 'Diproses',
          statusApproval: 'Menunggu Persetujuan',
          statusPemenuhan: 'Menunggu Pengadaan',
          statusPengiriman: 'Belum Dikirim',
          statusPenagihan: 'Tagihan DP Terbit',
          notes: 'Proyek ruang kontrol tanur induksi Pulogadung. Perlu persetujuan Pimpinan & pengadaan tambahan OPzV.'
        },
        {
          id: 'SO-202611-0010',
          clientPoNumber: 'PO/DPI-DC/2026/1104',
          customerId: 'CUST-001',
          customerName: 'PT. Daya Pustaka Indonesia',
          orderDate: '2026-11-04',
          deliveryTarget: '2026-11-10',
          paymentTerm: 'NET 30',
          poFileName: 'PO-DayaPustaka-1104.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-RTR-12100', name: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)', qty: 24, unit: 'Unit', price: 3150000 },
            { sku: 'SKU-ABL-MS3K', name: 'UPS Ablerex Mars II MS3000RT (3 kVA / 2.7 kW Online)', qty: 4, unit: 'Unit', price: 14500000 }
          ],
          dpp: 133600000,
          ppn: 14696000,
          total: 148296000,
          statusOrder: 'Diproses',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Stok Direservasi',
          statusPengiriman: 'Terkirim Sebagian',
          statusPenagihan: 'Ditagih Sebagian',
          notes: 'Pengiriman Tahap 1 (16 baterai + 2 UPS) sudah dikirim via SJ-202611-0008. Sisa dikirim minggu depan.'
        },
        {
          id: 'SO-202611-0009',
          clientPoNumber: 'SAI/PROC/PO/2026/773',
          customerId: 'CUST-004',
          customerName: 'PT. Sumber Abadi Indonesia',
          orderDate: '2026-11-03',
          deliveryTarget: '2026-11-09',
          paymentTerm: 'NET 14',
          poFileName: 'PO-SumberAbadi-773.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-AVR-30KVA', name: 'Servo Voltage Stabilizer 3-Phase 30 kVA Heavy Industrial', qty: 3, unit: 'Unit', price: 31500000 },
            { sku: 'SKU-RTR-12200', name: 'Baterai RITAR RA12-200 (12V 200Ah Deep Cycle)', qty: 8, unit: 'Unit', price: 5850000 }
          ],
          dpp: 141300000,
          ppn: 15543000,
          total: 156843000,
          statusOrder: 'Diproses',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Siap Kirim',
          statusPengiriman: 'Siap Kirim Gudang',
          statusPenagihan: 'Belum Ditagih',
          notes: 'Lini robotik stamping Cikarang. Seluruh unit telah lolos QC beban penuh, siap terbit Surat Jalan.'
        },
        {
          id: 'SO-202611-0008',
          clientPoNumber: 'PO-IVF/UTL/XI/029',
          customerId: 'CUST-005',
          customerName: 'PT. Indovicker Furnitama',
          orderDate: '2026-11-02',
          deliveryTarget: '2026-11-12',
          paymentTerm: 'NET 30',
          poFileName: 'PO-Indovicker-029.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-INV-10KW', name: 'Hybrid Solar Inverter 10 kW 48V Pure Sine Wave Industrial', qty: 2, unit: 'Unit', price: 28000000 },
            { sku: 'SKU-SLR-550W', name: 'Solar Panel Monocrystalline 550Wp Half-Cut Tier-1', qty: 30, unit: 'Panel', price: 2650000 }
          ],
          dpp: 135500000,
          ppn: 14905000,
          total: 150405000,
          statusOrder: 'Dikonfirmasi',
          statusApproval: 'Menunggu Persetujuan',
          statusPemenuhan: 'Stok Direservasi',
          statusPengiriman: 'Belum Dikirim',
          statusPenagihan: 'Belum Ditagih',
          notes: 'Rooftop solar backup gedung administrasi pabrik Jatake. Menunggu approval Direktur.'
        },
        {
          id: 'SO-202611-0007',
          clientPoNumber: 'BIZZY-ENT-PO-99201',
          customerId: 'CUST-006',
          customerName: 'PT. Bizzy Commerce Indonesia',
          orderDate: '2026-11-01',
          deliveryTarget: '2026-11-06',
          paymentTerm: 'NET 30',
          poFileName: 'PO-BizzyCommerce-99201.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-ABL-MS10K', name: 'UPS Ablerex Mars II MS10000RT (10 kVA Online Rack/Tower)', qty: 3, unit: 'Unit', price: 36800000 },
            { sku: 'SKU-BSB-FT150', name: 'Baterai BSB FT12-150 (12V 150Ah Front Terminal Telecom)', qty: 16, unit: 'Unit', price: 4950000 }
          ],
          dpp: 189600000,
          ppn: 20856000,
          total: 210456000,
          statusOrder: 'Diproses',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Terpenuhi Penuh',
          statusPengiriman: 'Terkirim Penuh',
          statusPenagihan: 'Invoice Terbit',
          notes: 'Fulfillment Hub Sunter & Cikarang. Barang sudah diterima (BAST lengkap), menunggu jatuh tempo invoice.'
        },
        {
          id: 'SO-202610-0006',
          clientPoNumber: 'PO/JASTEL/X/2026/071',
          customerId: 'CUST-002',
          customerName: 'PT. Jasnita Telekomindo Tbk',
          orderDate: '2026-10-24',
          deliveryTarget: '2026-10-30',
          paymentTerm: 'NET 45',
          poFileName: 'PO-Jasnita-071.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-BSB-FT150', name: 'Baterai BSB FT12-150 (12V 150Ah Front Terminal Telecom)', qty: 24, unit: 'Unit', price: 4950000 }
          ],
          dpp: 118800000,
          ppn: 13068000,
          total: 131868000,
          statusOrder: 'Selesai',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Terpenuhi Penuh',
          statusPengiriman: 'Terkirim Penuh',
          statusPenagihan: 'Lunas',
          notes: 'Penggantian baterai shelter BTS Jabodetabek. Pembayaran lunas via Mandiri.'
        },
        {
          id: 'SO-202610-0005',
          clientPoNumber: 'PO/DPI-DC/2026/1019',
          customerId: 'CUST-001',
          customerName: 'PT. Daya Pustaka Indonesia',
          orderDate: '2026-10-18',
          deliveryTarget: '2026-10-25',
          paymentTerm: 'NET 30',
          poFileName: 'PO-DayaPustaka-1019.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-ABL-MS3K', name: 'UPS Ablerex Mars II MS3000RT (3 kVA / 2.7 kW Online)', qty: 6, unit: 'Unit', price: 14500000 }
          ],
          dpp: 87000000,
          ppn: 9570000,
          total: 96570000,
          statusOrder: 'Diproses',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Terpenuhi Penuh',
          statusPengiriman: 'Terkirim Penuh',
          statusPenagihan: 'Jatuh Tempo',
          notes: 'Pengiriman selesai 24 Okt 2026. Invoice INV-202610-0004 melewati batas termin, perlu follow-up Finance.'
        },
        {
          id: 'SO-202610-0004',
          clientPoNumber: 'PO-MSTEEL/ELC/2026/380',
          customerId: 'CUST-003',
          customerName: 'PT. The Master Steel Mfc',
          orderDate: '2026-10-14',
          deliveryTarget: '2026-10-22',
          paymentTerm: 'DP 30% + Pelunasan',
          poFileName: 'PO-MasterSteel-380.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-AVR-30KVA', name: 'Servo Voltage Stabilizer 3-Phase 30 kVA Heavy Industrial', qty: 4, unit: 'Unit', price: 31500000 }
          ],
          dpp: 126000000,
          ppn: 13860000,
          total: 139860000,
          statusOrder: 'Selesai',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Terpenuhi Penuh',
          statusPengiriman: 'Terkirim Penuh',
          statusPenagihan: 'Lunas',
          notes: 'Instalasi & komisioning selesai di pabrik Pulogadung. Pelunasan diterima via BCA.'
        },
        {
          id: 'SO-202610-0003',
          clientPoNumber: 'SAI/PROC/PO/2026/710',
          customerId: 'CUST-004',
          customerName: 'PT. Sumber Abadi Indonesia',
          orderDate: '2026-10-10',
          deliveryTarget: '2026-10-16',
          paymentTerm: 'NET 14',
          poFileName: 'PO-SumberAbadi-710.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-RTR-12100', name: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)', qty: 30, unit: 'Unit', price: 3150000 }
          ],
          dpp: 94500000,
          ppn: 10395000,
          total: 104895000,
          statusOrder: 'Diproses',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Terpenuhi Penuh',
          statusPengiriman: 'Terkirim Penuh',
          statusPenagihan: 'Jatuh Tempo',
          notes: 'BAST sudah ditandatangani. Tagihan INV-202610-0002 jatuh tempo 4 hari lalu.'
        },
        {
          id: 'SO-202610-0002',
          clientPoNumber: 'PO-IVF/UTL/X/011',
          customerId: 'CUST-005',
          customerName: 'PT. Indovicker Furnitama',
          orderDate: '2026-10-05',
          deliveryTarget: '2026-10-12',
          paymentTerm: 'NET 30',
          poFileName: 'PO-Indovicker-011.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-RTR-12200', name: 'Baterai RITAR RA12-200 (12V 200Ah Deep Cycle)', qty: 12, unit: 'Unit', price: 5850000 }
          ],
          dpp: 70200000,
          ppn: 7722000,
          total: 77922000,
          statusOrder: 'Selesai',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Terpenuhi Penuh',
          statusPengiriman: 'Terkirim Penuh',
          statusPenagihan: 'Lunas',
          notes: 'Penggantian bank baterai forklift elektrik & UPS ruang server Jatake. Lunas.'
        },
        {
          id: 'SO-202610-0001',
          clientPoNumber: 'BIZZY-ENT-PO-98810',
          customerId: 'CUST-006',
          customerName: 'PT. Bizzy Commerce Indonesia',
          orderDate: '2026-10-02',
          deliveryTarget: '2026-10-09',
          paymentTerm: 'NET 30',
          poFileName: 'PO-BizzyCommerce-98810.pdf',
          salesPic: 'Nadia Pramesti',
          items: [
            { sku: 'SKU-INV-10KW', name: 'Hybrid Solar Inverter 10 kW 48V Pure Sine Wave Industrial', qty: 2, unit: 'Unit', price: 28000000 },
            { sku: 'SKU-RTR-12200', name: 'Baterai RITAR RA12-200 (12V 200Ah Deep Cycle)', qty: 8, unit: 'Unit', price: 5850000 }
          ],
          dpp: 102800000,
          ppn: 11308000,
          total: 114108000,
          statusOrder: 'Selesai',
          statusApproval: 'Disetujui',
          statusPemenuhan: 'Terpenuhi Penuh',
          statusPengiriman: 'Terkirim Penuh',
          statusPenagihan: 'Lunas',
          notes: 'Proyek backup power hub logistik Bizzy BSD. Lunas tepat waktu.'
        }
      ],

      /* --- PENGADAAN & PO SUPPLIER (PO-YYYYMM-XXXX) --- */
      procurements: [
        {
          id: 'PO-202611-0005',
          supplierId: 'SUP-002',
          supplierName: 'BSB Power Co., Ltd',
          refOrderId: 'SO-202611-0011',
          orderDate: '2026-11-05',
          etaDate: '2026-11-16',
          statusApproval: 'Menunggu Persetujuan',
          statusReceiving: 'Belum Diterima',
          items: [
            { sku: 'SKU-BSB-OPZV500', name: 'Baterai BSB OPzV 2V 500Ah Tubular Gel Industrial', qty: 36, unit: 'Cell', hpp: 4200000 },
            { sku: 'SKU-BSB-FT150', name: 'Baterai BSB FT12-150 (12V 150Ah Front Terminal Telecom)', qty: 24, unit: 'Unit', hpp: 3900000 }
          ],
          totalHpp: 244800000,
          notes: 'Restock proyek PT. The Master Steel Mfc & safety stock gudang Bekasi.'
        },
        {
          id: 'PO-202611-0004',
          supplierId: 'SUP-001',
          supplierName: 'Ritar Power International Ltd',
          refOrderId: 'SO-202611-0009',
          orderDate: '2026-11-03',
          etaDate: '2026-11-12',
          statusApproval: 'Disetujui',
          statusReceiving: 'Dalam Perjalanan',
          items: [
            { sku: 'SKU-RTR-12200', name: 'Baterai RITAR RA12-200 (12V 200Ah Deep Cycle)', qty: 24, unit: 'Unit', hpp: 4650000 }
          ],
          totalHpp: 111600000,
          notes: 'Pengisian ulang stok kritis RITAR 200Ah Deep Cycle.'
        },
        {
          id: 'PO-202610-0003',
          supplierId: 'SUP-003',
          supplierName: 'Ablerex Electronics Co., Ltd',
          refOrderId: 'SO-202611-0007',
          orderDate: '2026-10-25',
          etaDate: '2026-11-02',
          statusApproval: 'Disetujui',
          statusReceiving: 'Diterima Penuh',
          items: [
            { sku: 'SKU-ABL-MS10K', name: 'UPS Ablerex Mars II MS10000RT (10 kVA Online Rack/Tower)', qty: 6, unit: 'Unit', hpp: 28500000 },
            { sku: 'SKU-ABL-ARS30K', name: 'UPS Ablerex Ares 30 kVA 3-Phase Online Transformerless', qty: 2, unit: 'Unit', hpp: 86000000 }
          ],
          totalHpp: 343000000,
          notes: 'Telah diterima di Gudang Bekasi via GR-202611-0004.'
        }
      ],

      /* --- RIWAYAT PENERIMAAN BARANG & QC (GR-YYYYMM-XXXX) --- */
      goodsReceipts: [
        {
          id: 'GR-202611-0004',
          poSupplierId: 'PO-202610-0003',
          supplierName: 'Ablerex Electronics Co., Ltd',
          date: '2026-11-02',
          inspector: 'Budi Santoso (Gudang & QC)',
          sku: 'SKU-ABL-MS10K',
          skuName: 'UPS Ablerex Mars II MS10000RT (10 kVA Online Rack/Tower)',
          qtyReceived: 6,
          qtyPassed: 6,
          qtyHold: 0,
          rackTarget: 'RAK-B01',
          notes: 'Tegangan output stabil 230V ±1%, lolos burn-in test 4 jam.'
        },
        {
          id: 'GR-202611-0003',
          poSupplierId: 'PO-202610-0002',
          supplierName: 'Ritar Power International Ltd',
          date: '2026-11-01',
          inspector: 'Budi Santoso (Gudang & QC)',
          sku: 'SKU-RTR-12100',
          skuName: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)',
          qtyReceived: 40,
          qtyPassed: 38,
          qtyHold: 2,
          rackTarget: 'RAK-A01',
          notes: '38 unit tegangan float 13.6V normal. 2 unit casing lecet diisolasi ke RAK-QC (Stok Tertahan).'
        }
      ],

      /* --- BUKU BESAR MUTASI STOK (STOCK LEDGER) --- */
      stockLedger: [
        { id: 'MUT-009', date: '2026-11-06 09:40', sku: 'SKU-BSB-FT150', skuName: 'Baterai BSB FT12-150', type: 'RESERVASI', qty: 16, refDoc: 'SO-202611-0012', pic: 'Nadia Pramesti', note: 'Reservasi otomatis PO PT. Jasnita Telekomindo Tbk' },
        { id: 'MUT-008', date: '2026-11-05 15:20', sku: 'SKU-ABL-ARS30K', skuName: 'UPS Ablerex Ares 30 kVA 3-Phase', type: 'RESERVASI', qty: 2, refDoc: 'SO-202611-0011', pic: 'Nadia Pramesti', note: 'Reservasi proyek PT. The Master Steel Mfc' },
        { id: 'MUT-007', date: '2026-11-05 11:10', sku: 'SKU-RTR-12100', skuName: 'Baterai RITAR RA12-100', type: 'KELUAR', qty: -16, refDoc: 'SJ-202611-0008', pic: 'Budi Santoso', note: 'Pengiriman parsial Tahap 1 ke PT. Daya Pustaka Indonesia' },
        { id: 'MUT-006', date: '2026-11-03 14:05', sku: 'SKU-AVR-30KVA', skuName: 'Servo Stabilizer 3-Phase 30 kVA', type: 'RESERVASI', qty: 3, refDoc: 'SO-202611-0009', pic: 'Nadia Pramesti', note: 'Reservasi PO PT. Sumber Abadi Indonesia' },
        { id: 'MUT-005', date: '2026-11-02 16:30', sku: 'SKU-ABL-MS10K', skuName: 'UPS Ablerex Mars II MS10000RT', type: 'MASUK', qty: 6, refDoc: 'GR-202611-0004', pic: 'Budi Santoso', note: 'Penerimaan prinsipal Ablerex lolos QC 100%' },
        { id: 'MUT-004', date: '2026-11-01 10:15', sku: 'SKU-RTR-12100', skuName: 'Baterai RITAR RA12-100', type: 'MASUK', qty: 38, refDoc: 'GR-202611-0003', pic: 'Budi Santoso', note: 'Penerimaan layak pakai ke RAK-A01' },
        { id: 'MUT-003', date: '2026-11-01 10:18', sku: 'SKU-RTR-12100', skuName: 'Baterai RITAR RA12-100', type: 'TERTAHAN', qty: 2, refDoc: 'GR-202611-0003', pic: 'Budi Santoso', note: 'Karantina 2 unit ke RAK-QC untuk klaim prinsipal' }
      ],

      /* --- PENGIRIMAN & SURAT JALAN (SJ-YYYYMM-XXXX) --- */
      deliveries: [
        {
          id: 'SJ-202611-0008',
          orderId: 'SO-202611-0010',
          clientPoNumber: 'PO/DPI-DC/2026/1104',
          customerName: 'PT. Daya Pustaka Indonesia',
          deliveryDate: '2026-11-05',
          driverName: 'Pak Slamet Riyadi',
          vehiclePlate: 'B 9482 KXT (Blindvan Box NPP-02)',
          deliveryType: 'Parsial (Tahap 1)',
          status: 'Terkirim & BAST',
          bastFileName: 'BAST-SJ-202611-0008-Signed.pdf',
          address: 'Kawasan Industri Pulogadung Blok J-14, Jakarta Timur',
          recipientPic: 'Bpk. Hendra Wijaya',
          items: [
            { sku: 'SKU-RTR-12100', name: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)', qty: 16, unit: 'Unit', yearCode: '2026', sealNumber: 'SGL-RTR-2611-001 s/d 016', serialRange: 'RTR100-2611-001 s/d 016' },
            { sku: 'SKU-ABL-MS3K', name: 'UPS Ablerex Mars II MS3000RT (3 kVA Online)', qty: 2, unit: 'Unit', yearCode: '2026', sealNumber: 'SGL-ABL-2611-001, 002', serialRange: 'ABL3K-99201, ABL3K-99202' }
          ]
        },
        {
          id: 'SJ-202611-0007',
          orderId: 'SO-202611-0007',
          clientPoNumber: 'BIZZY-ENT-PO-99201',
          customerName: 'PT. Bizzy Commerce Indonesia',
          deliveryDate: '2026-11-04',
          driverName: 'Pak Dedi Kurniawan',
          vehiclePlate: 'B 9104 KXA (Engkel Box NPP-01)',
          deliveryType: 'Pengiriman Penuh',
          status: 'Terkirim & BAST',
          bastFileName: 'BAST-SJ-202611-0007-Signed.pdf',
          address: 'Sovereign Plaza / Hub Fulfillment Bizzy Sunter',
          recipientPic: 'Bpk. Dimas Anggara',
          items: [
            { sku: 'SKU-ABL-MS10K', name: 'UPS Ablerex Mars II MS10000RT (10 kVA Online)', qty: 3, unit: 'Unit', yearCode: '2026', sealNumber: 'SGL-ABL-10K-88101 s/d 103', serialRange: 'ABL10K-88101 s/d 88103' },
            { sku: 'SKU-BSB-FT150', name: 'Baterai BSB FT12-150 (12V 150Ah Front Terminal)', qty: 16, unit: 'Unit', yearCode: '2026', sealNumber: 'SGL-BSB-4401 s/d 4416', serialRange: 'BSB150-4401 s/d 4416' }
          ]
        }
      ],

      /* --- PENAGIHAN & INVOICE RESMI (INV-YYYYMM-XXXX) --- */
      invoices: [
        {
          id: 'INV-202611-0006',
          orderId: 'SO-202611-0011',
          clientPoNumber: 'PO-MSTEEL/ELC/2026/412',
          customerName: 'PT. The Master Steel Mfc',
          invoiceDate: '2026-11-05',
          dueDate: '2026-11-12',
          billingType: 'Tagihan DP 30%',
          dpp: 106080000,
          ppn: 11668800,
          total: 117748800,
          paidAmount: 0,
          status: 'Belum Lunas',
          bankRef: 'BCA 521-098-7741'
        },
        {
          id: 'INV-202611-0005',
          orderId: 'SO-202611-0007',
          clientPoNumber: 'BIZZY-ENT-PO-99201',
          customerName: 'PT. Bizzy Commerce Indonesia',
          invoiceDate: '2026-11-04',
          dueDate: '2026-12-04',
          billingType: 'Pelunasan Penuh (100%)',
          dpp: 189600000,
          ppn: 20856000,
          total: 210456000,
          paidAmount: 0,
          status: 'Belum Lunas',
          bankRef: 'Mandiri 156-00-0988234-5'
        },
        {
          id: 'INV-202610-0004',
          orderId: 'SO-202610-0005',
          clientPoNumber: 'PO/DPI-DC/2026/1019',
          customerName: 'PT. Daya Pustaka Indonesia',
          invoiceDate: '2026-10-05',
          dueDate: '2026-11-04',
          billingType: 'Pelunasan Penuh (100%)',
          dpp: 87000000,
          ppn: 9570000,
          total: 96570000,
          paidAmount: 0,
          status: 'Jatuh Tempo',
          bankRef: 'BCA 521-098-7741'
        },
        {
          id: 'INV-202610-0003',
          orderId: 'SO-202610-0006',
          clientPoNumber: 'PO/JASTEL/X/2026/071',
          customerName: 'PT. Jasnita Telekomindo Tbk',
          invoiceDate: '2026-10-25',
          dueDate: '2026-12-09',
          billingType: 'Pelunasan Penuh (100%)',
          dpp: 118800000,
          ppn: 13068000,
          total: 131868000,
          paidAmount: 131868000,
          status: 'Lunas',
          bankRef: 'Mandiri 156-00-0988234-5'
        },
        {
          id: 'INV-202610-0002',
          orderId: 'SO-202610-0003',
          clientPoNumber: 'SAI/PROC/PO/2026/710',
          customerName: 'PT. Sumber Abadi Indonesia',
          invoiceDate: '2026-10-16',
          dueDate: '2026-10-30',
          billingType: 'Pelunasan Penuh (100%)',
          dpp: 94500000,
          ppn: 10395000,
          total: 104895000,
          paidAmount: 0,
          status: 'Jatuh Tempo',
          bankRef: 'BCA 521-098-7741'
        }
      ],

      /* --- MANAJEMEN GARANSI & SEGEL HISTORY (PATOKAN TANGGAL SURAT JALAN) --- */
      warranties: [
        {
          id: 'GAR-202611-0001',
          refDeliveryId: 'SJ-202611-0008',
          orderId: 'SO-202611-0010',
          customerId: 'CUST-001',
          customerName: 'PT. Daya Pustaka Indonesia',
          sku: 'SKU-RTR-12100',
          productName: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)',
          qty: 16,
          unit: 'Unit',
          yearCode: '2026',
          sealNumber: 'SGL-RTR-2611-001 s/d 016',
          startDate: '2026-11-05',
          endDate: '2027-11-05',
          durationMonths: 12,
          sealHistory: [
            { date: '2026-11-05', event: 'Penerbitan Surat Jalan SJ-202611-0008', customerName: 'PT. Daya Pustaka Indonesia', yearCode: '2026', sealNumber: 'SGL-RTR-2611-001 s/d 016', note: 'Garansi resmi aktif terhitung dari tanggal Surat Jalan.' }
          ]
        },
        {
          id: 'GAR-202611-0002',
          refDeliveryId: 'SJ-202611-0008',
          orderId: 'SO-202611-0010',
          customerId: 'CUST-001',
          customerName: 'PT. Daya Pustaka Indonesia',
          sku: 'SKU-ABL-MS3K',
          productName: 'UPS Ablerex Mars II MS3000RT (3 kVA Online)',
          qty: 2,
          unit: 'Unit',
          yearCode: '2026',
          sealNumber: 'SGL-ABL-2611-001, 002',
          startDate: '2026-11-05',
          endDate: '2028-11-05',
          durationMonths: 24,
          sealHistory: [
            { date: '2026-11-05', event: 'Penerbitan Surat Jalan SJ-202611-0008', customerName: 'PT. Daya Pustaka Indonesia', yearCode: '2026', sealNumber: 'SGL-ABL-2611-001, 002', note: 'Unit tersegel QC Gudang NPP Bekasi.' }
          ]
        },
        {
          id: 'GAR-202611-0003',
          refDeliveryId: 'SJ-202611-0007',
          orderId: 'SO-202611-0007',
          customerId: 'CUST-006',
          customerName: 'PT. Bizzy Commerce Indonesia',
          sku: 'SKU-ABL-MS10K',
          productName: 'UPS Ablerex Mars II MS10000RT (10 kVA Online)',
          qty: 3,
          unit: 'Unit',
          yearCode: '2026',
          sealNumber: 'SGL-ABL-10K-88101 s/d 103',
          startDate: '2026-11-04',
          endDate: '2028-11-04',
          durationMonths: 24,
          sealHistory: [
            { date: '2026-11-04', event: 'Penerbitan Surat Jalan SJ-202611-0007', customerName: 'PT. Bizzy Commerce Indonesia', yearCode: '2026', sealNumber: 'SGL-ABL-10K-88101 s/d 103', note: 'Instalasi & segel aktif di Hub Fulfillment Bizzy.' }
          ]
        },
        {
          id: 'GAR-202611-0004',
          refDeliveryId: 'SJ-202611-0007',
          orderId: 'SO-202611-0007',
          customerId: 'CUST-006',
          customerName: 'PT. Bizzy Commerce Indonesia',
          sku: 'SKU-BSB-FT150',
          productName: 'Baterai BSB FT12-150 (12V 150Ah Front Terminal)',
          qty: 16,
          unit: 'Unit',
          yearCode: '2026',
          sealNumber: 'SGL-BSB-4401 s/d 4416',
          startDate: '2026-11-04',
          endDate: '2028-11-04',
          durationMonths: 24,
          sealHistory: [
            { date: '2026-11-04', event: 'Penerbitan Surat Jalan SJ-202611-0007', customerName: 'PT. Bizzy Commerce Indonesia', yearCode: '2026', sealNumber: 'SGL-BSB-4401 s/d 4416', note: 'Garansi resmi 24 bulan aktif per tanggal Surat Jalan.' }
          ]
        },
        {
          id: 'GAR-202509-0001',
          refDeliveryId: 'SJ-202509-0004',
          orderId: 'SO-202509-0004',
          customerId: 'CUST-004',
          customerName: 'PT. Sumber Abadi Indonesia',
          sku: 'SKU-AVR-30KVA',
          productName: 'Servo Voltage Stabilizer 3-Phase 30 kVA Heavy Industrial',
          qty: 1,
          unit: 'Unit',
          yearCode: '2025',
          sealNumber: 'SGL-AVR-2509-009',
          startDate: '2025-09-10',
          endDate: '2026-09-10',
          durationMonths: 12,
          sealHistory: [
            { date: '2025-09-10', event: 'Penerbitan Surat Jalan SJ-202509-0004', customerName: 'PT. Sumber Abadi Indonesia', yearCode: '2025', sealNumber: 'SGL-AVR-2509-009', note: 'Unit terpasang di plant Jababeka II.' }
          ]
        }
      ],

      /* --- RIWAYAT KLAIM GARANSI PELANGGAN (DENGAN BUKTI FOTO KARDUS) --- */
      warrantyClaims: [
        {
          id: 'KLM-202611-0001',
          warrantyId: 'GAR-202611-0001',
          customerName: 'PT. Daya Pustaka Indonesia',
          sku: 'SKU-RTR-12100',
          productName: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)',
          yearCode: '2026',
          sealNumber: 'SGL-RTR-2611-001 s/d 016',
          newSealNumber: 'SGL-RTR-2611-016-R1',
          claimDate: '2026-11-25',
          startDate: '2026-11-05',
          endDate: '2027-11-05',
          issueDesc: '1 unit baterai mengalami drop tegangan di bawah 10.6V saat uji beban mingguan.',
          boxPhotoName: 'Foto-Kardus-Segel-RTR100.svg',
          boxPhotoDataUrl: 'data:image/svg+xml;utf8,%3Csvg xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22 width%3D%22480%22 height%3D%22280%22 viewBox%3D%220 0 480 280%22%3E%3Crect width%3D%22480%22 height%3D%22280%22 fill%3D%22%23f1f5f9%22/%3E%3Crect x%3D%2260%22 y%3D%2235%22 width%3D%22360%22 height%3D%22210%22 rx%3D%2214%22 fill%3D%22%23d9b98c%22/%3E%3Crect x%3D%2288%22 y%3D%2262%22 width%3D%22180%22 height%3D%2266%22 rx%3D%226%22 fill%3D%22%23ffffff%22/%3E%3Ctext x%3D%22102%22 y%3D%2290%22 font-family%3D%22Arial%22 font-size%3D%2214%22 font-weight%3D%22bold%22 fill%3D%22%230a1b33%22%3ERITAR RA12-100%3C/text%3E%3Ctext x%3D%22102%22 y%3D%22112%22 font-family%3D%22monospace%22 font-size%3D%2212%22 fill%3D%22%23475569%22%3ETHN 2026 | SGL-RTR-2611-016%3C/text%3E%3Crect x%3D%22290%22 y%3D%2268%22 width%3D%22100%22 height%3D%2240%22 rx%3D%226%22 fill%3D%22%230c4a96%22/%3E%3Ctext x%3D%22305%22 y%3D%2293%22 font-family%3D%22Arial%22 font-size%3D%2212%22 font-weight%3D%22bold%22 fill%3D%22%23ffffff%22%3ESEGEL UTUH%3C/text%3E%3Ctext x%3D%2290%22 y%3D%22170%22 font-family%3D%22Arial%22 font-size%3D%2213%22 font-weight%3D%22bold%22 fill%3D%22%23452c14%22%3EBUKTI KARDUS &amp; LABEL GARANSI PT NPP%3C/text%3E%3C/svg%3E',
          status: 'Disetujui / Tukar Segel'
        }
      ],

      /* --- DATA OPX (OPERATIONAL EXPENDITURE) --- */
      opxRecords: [
        {
          id: 'OPX-202611-0004',
          date: '2026-11-06',
          category: 'Logistik & Armada',
          description: 'BBM & E-Toll Armada Blindvan Pengiriman Rute Jakarta Timur – Cikarang',
          amount: 1250000,
          proofNote: 'Struk SPBU Pertamina & Rekap E-Toll Mandiri',
          createdBy: 'Siti Rahmawati'
        },
        {
          id: 'OPX-202611-0003',
          date: '2026-11-05',
          category: 'Operasional Gudang',
          description: 'Pembelian Pallet Kayu Export, Stretch Film & Bubblewrap Packing UPS',
          amount: 2850000,
          proofNote: 'Kwitansi Toko Kemasan Bekasi #INV-PK-882',
          createdBy: 'Siti Rahmawati'
        },
        {
          id: 'OPX-202611-0002',
          date: '2026-11-03',
          category: 'Utilitas & Kantor',
          description: 'Tagihan Listrik Gudang & AC Ruang Presisi Baterai (Controlled Humidity)',
          amount: 4650000,
          proofNote: 'Token/Tagihan PLN Industri No. Pel 53810029182',
          createdBy: 'Dewi Lestari'
        },
        {
          id: 'OPX-202611-0001',
          date: '2026-11-01',
          category: 'Gaji & Tunjangan',
          description: 'Uang Lembur Tim Teknis Uji Beban QC & Bongkar Muat Kontainer',
          amount: 3400000,
          proofNote: 'Slip Rekap Absensi QC Gudang Minggu 1',
          createdBy: 'Siti Rahmawati'
        }
      ],

      /* --- DATA PEMASUKAN MANUAL (DI LUAR INVOICE PO LUNAS) --- */
      manualIncomes: [
        {
          id: 'INC-202611-0002',
          date: '2026-11-06',
          description: 'Jasa Instalasi, Setting Parameter & Commissioning UPS On-Site Pulogadung',
          amount: 6500000,
          account: 'BCA 521-098-7741',
          createdBy: 'Siti Rahmawati'
        },
        {
          id: 'INC-202611-0001',
          date: '2026-11-02',
          description: 'Jasa Preventive Maintenance & Load Test Bank Baterai Triwulan',
          amount: 4200000,
          account: 'Mandiri 156-00-0988234-5',
          createdBy: 'Siti Rahmawati'
        }
      ],

      /* --- ARSIP DOKUMEN INTERNAL --- */
      archives: [
        { id: 'ARC-2026-011', docType: 'PO Asli Pelanggan', docNumber: 'PO/JASTEL/XI/2026/089', refId: 'SO-202611-0012', partner: 'PT. Jasnita Telekomindo Tbk', date: '2026-11-06', fileName: 'PO-Jasnita-089-Signed.pdf', uploadedBy: 'Nadia Pramesti' },
        { id: 'ARC-2026-010', docType: 'PO Asli Pelanggan', docNumber: 'PO-MSTEEL/ELC/2026/412', refId: 'SO-202611-0011', partner: 'PT. The Master Steel Mfc', date: '2026-11-05', fileName: 'PO-MasterSteel-412-Stempel.pdf', uploadedBy: 'Nadia Pramesti' },
        { id: 'ARC-2026-009', docType: 'Surat Jalan', docNumber: 'SJ-202611-0008', refId: 'SO-202611-0010', partner: 'PT. Daya Pustaka Indonesia', date: '2026-11-05', fileName: 'SJ-202611-0008-Signed.pdf', uploadedBy: 'Budi Santoso' },
        { id: 'ARC-2026-008', docType: 'Invoice Resmi', docNumber: 'INV-202611-0005', refId: 'SO-202611-0007', partner: 'PT. Bizzy Commerce Indonesia', date: '2026-11-04', fileName: 'INV-202611-0005.pdf', uploadedBy: 'Siti Rahmawati' },
        { id: 'ARC-2026-007', docType: 'Surat Garansi', docNumber: 'GAR-202611-0003', refId: 'SJ-202611-0007', partner: 'PT. Bizzy Commerce Indonesia', date: '2026-11-04', fileName: 'GAR-202611-0003.pdf', uploadedBy: 'Budi Santoso' }
      ],

      /* --- LOG AUDIT TRAIL SISTEM --- */
      auditLogs: [
        { id: 'LOG-1008', timestamp: '2026-11-06 10:15:22', user: 'Tim Operasional & Logistik', role: 'Operasional', action: 'INPUT_PO_PELANGGAN', target: 'SO-202611-0012', detail: 'Membuat pesanan baru PT. Jasnita Telekomindo Tbk senilai Rp 169.608.000 (Menunggu Approval)' },
        { id: 'LOG-1007', timestamp: '2026-11-05 16:40:10', user: 'Siti Rahmawati', role: 'Finance', action: 'TERBIT_INVOICE_DP', target: 'INV-202611-0006', detail: 'Menerbitkan Tagihan DP 30% untuk PT. The Master Steel Mfc (SO-202611-0011)' },
        { id: 'LOG-1006', timestamp: '2026-11-05 14:12:05', user: 'Tim Operasional & Logistik', role: 'Operasional', action: 'CETAK_SURAT_JALAN', target: 'SJ-202611-0008', detail: 'Menerbitkan Surat Jalan pengiriman parsial Tahap 1 ke PT. Daya Pustaka Indonesia' },
        { id: 'LOG-1005', timestamp: '2026-11-04 11:30:49', user: 'Raja Daffa', role: 'Super Admin', action: 'APPROVE_SO', target: 'SO-202611-0010', detail: 'Menyetujui PO Pelanggan PT. Daya Pustaka Indonesia & mengaktifkan kuota pengiriman' },
        { id: 'LOG-1004', timestamp: '2026-11-02 16:28:00', user: 'Tim Operasional & Logistik', role: 'Operasional', action: 'QC_GOODS_RECEIPT', target: 'GR-202611-0004', detail: 'Menerima 6 unit UPS Ablerex 10 kVA dari PO-202610-0003 (100% Lolos QC -> RAK-B01)' }
      ],

      /* --- MASTER PENGGUNA & RBAC (KELOLA USER) --- */
      users: [
        { id: 'USR-001', name: 'Raja Daffa', title: 'Direktur Utama', email: 'admin@nusantarapuncakperkasa.co.id', phone: '0811-9234-881', role: 'Super Admin', status: 'Aktif', lastLogin: '2026-11-07 14:30' },
        { id: 'USR-002', name: 'Ir. Darmawan Putra', title: 'Direktur Operasional', email: 'darmawan@nusantarapuncakperkasa.co.id', phone: '0812-1100-4521', role: 'Super Admin', status: 'Aktif', lastLogin: '2026-11-06 17:05' },
        { id: 'USR-003', name: 'Nadia Pramesti', title: 'Staff Sales & Administrasi PO', email: 'operasional@nusantarapuncakperkasa.co.id', phone: '0812-8877-3321', role: 'Operasional', status: 'Aktif', lastLogin: '2026-11-07 11:15' },
        { id: 'USR-004', name: 'Hendra Gunawan', title: 'Staff Pengadaan Supplier', email: 'hendra@nusantarapuncakperkasa.co.id', phone: '0813-5521-7710', role: 'Operasional', status: 'Aktif', lastLogin: '2026-11-07 09:42' },
        { id: 'USR-005', name: 'Budi Santoso', title: 'Kepala Gudang & QC', email: 'budi@nusantarapuncakperkasa.co.id', phone: '0815-9012-3344', role: 'Operasional', status: 'Aktif', lastLogin: '2026-11-07 08:20' },
        { id: 'USR-006', name: 'Agus Riyanto', title: 'Koordinator Armada Pengiriman', email: 'agus@nusantarapuncakperkasa.co.id', phone: '0817-2233-9081', role: 'Operasional', status: 'Nonaktif', lastLogin: '2026-10-21 16:10' },
        { id: 'USR-007', name: 'Siti Rahmawati', title: 'Kepala Keuangan & Penagihan', email: 'finance@nusantarapuncakperkasa.co.id', phone: '0813-7722-1109', role: 'Finance', status: 'Aktif', lastLogin: '2026-11-07 13:45' },
        { id: 'USR-008', name: 'Dewi Lestari', title: 'Staff Rekonsiliasi Bank', email: 'dewi@nusantarapuncakperkasa.co.id', phone: '0819-4455-6612', role: 'Finance', status: 'Aktif', lastLogin: '2026-11-06 15:30' }
      ]
    };
  }

  /* ==========================================================================
     3. INISIALISASI & PERSISTENSI DATABASE DI LOCALSTORAGE
     ========================================================================== */
  function isPageReload() {
    try {
      var navEntries = performance.getEntriesByType && performance.getEntriesByType('navigation');
      if (navEntries && navEntries.length > 0) {
        return navEntries[0].type === 'reload';
      }
      if (window.performance && window.performance.navigation) {
        return window.performance.navigation.type === 1; // 1 = TYPE_RELOAD
      }
    } catch (e) {
      /* ignore */
    }
    return false;
  }

  function loadDatabase() {
    if (isPageReload()) {
      return resetDatabase();
    }
    try {
      var raw = localStorage.getItem(STORAGE_KEY_DB);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.meta && parsed.meta.version === '2.0.0-CR28NOV' && Array.isArray(parsed.orders)) {
          if (!Array.isArray(parsed.users) || !parsed.users.length || !parsed.users[0].title) {
            parsed.users = createInitialDatabase().users;
            saveDatabase(parsed);
          }
          return parsed;
        }
      }
    } catch (err) {
      console.warn('Gagal membaca localStorage DB, menggunakan data default:', err);
    }
    var fresh = createInitialDatabase();
    saveDatabase(fresh);
    return fresh;
  }

  function saveDatabase(dbObj) {
    try {
      localStorage.setItem(STORAGE_KEY_DB, JSON.stringify(dbObj || window.NPP_ERP_DATA));
    } catch (err) {
      console.warn('Gagal menyimpan DB ke localStorage:', err);
    }
  }

  function resetDatabase() {
    var fresh = createInitialDatabase();
    window.NPP_ERP_DATA = fresh;
    saveDatabase(fresh);
    return fresh;
  }

  window.NPP_ERP_DATA = loadDatabase();

  /* ==========================================================================
     4. UTILITAS FORMATTING & BADGE MAPPER
     ========================================================================== */
  function formatRupiah(amount) {
    var num = Number(amount) || 0;
    return 'Rp ' + num.toLocaleString('id-ID');
  }

  function formatMoneyRBAC(amount, isHpp) {
    var role = RoleManager.getCurrentRoleConfig();
    if (!role.canViewPrice) {
      return '<span class="badge-status badge-neutral" title="Disembunyikan oleh proteksi peran">Terproteksi</span>';
    }
    if (isHpp && !role.canViewHPP) {
      return '<span class="badge-status badge-neutral" title="HPP Terproteksi">HPP Terproteksi</span>';
    }
    return formatRupiah(amount);
  }

  function terbilang(nominal) {
    var angka = Math.floor(Math.abs(Number(nominal) || 0));
    var huruf = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    function convert(n) {
      if (n < 12) return huruf[n];
      if (n < 20) return convert(n - 10) + ' Belas';
      if (n < 100) return convert(Math.floor(n / 10)) + ' Puluh' + (n % 10 !== 0 ? ' ' + convert(n % 10) : '');
      if (n < 200) return 'Seratus' + (n % 100 !== 0 ? ' ' + convert(n % 100) : '');
      if (n < 1000) return convert(Math.floor(n / 100)) + ' Ratus' + (n % 100 !== 0 ? ' ' + convert(n % 100) : '');
      if (n < 2000) return 'Seribu' + (n % 1000 !== 0 ? ' ' + convert(n % 1000) : '');
      if (n < 1000000) return convert(Math.floor(n / 1000)) + ' Ribu' + (n % 1000 !== 0 ? ' ' + convert(n % 1000) : '');
      if (n < 1000000000) return convert(Math.floor(n / 1000000)) + ' Juta' + (n % 1000000 !== 0 ? ' ' + convert(n % 1000000) : '');
      if (n < 1000000000000) return convert(Math.floor(n / 1000000000)) + ' Miliar' + (n % 1000000000 !== 0 ? ' ' + convert(n % 1000000000) : '');
      return convert(Math.floor(n / 1000000000000)) + ' Triliun' + (n % 1000000000000 !== 0 ? ' ' + convert(n % 1000000000000) : '');
    }
    if (angka === 0) return 'Nol Rupiah';
    return (convert(angka).trim() + ' Rupiah').replace(/\s+/g, ' ');
  }

  function getStatusBadgeClass(statusText) {
    var s = String(statusText || '').toLowerCase();
    if (
      s.indexOf('disetujui') !== -1 ||
      s.indexOf('lunas') !== -1 ||
      s.indexOf('selesai') !== -1 ||
      s.indexOf('terpenuhi') !== -1 ||
      s.indexOf('terkirim penuh') !== -1 ||
      s.indexOf('siap kirim') !== -1 ||
      s.indexOf('diterima penuh') !== -1 ||
      s.indexOf('aktif') !== -1 ||
      s.indexOf('normal') !== -1 ||
      s.indexOf('aman') !== -1 ||
      s.indexOf('tayang') !== -1 ||
      s.indexOf('masuk') !== -1
    ) {
      return 'badge-success';
    }
    if (
      s.indexOf('menunggu') !== -1 ||
      s.indexOf('diajukan') !== -1 ||
      s.indexOf('sebagian') !== -1 ||
      s.indexOf('perjalanan') !== -1 ||
      s.indexOf('tagihan dp') !== -1 ||
      s.indexOf('invoice terbit') !== -1 ||
      s.indexOf('belum lunas') !== -1 ||
      s.indexOf('kritis') !== -1
    ) {
      return 'badge-warning';
    }
    if (
      s.indexOf('jatuh tempo') !== -1 ||
      s.indexOf('ditolak') !== -1 ||
      s.indexOf('tertahan') !== -1 ||
      s.indexOf('habis') !== -1 ||
      s.indexOf('keluar') !== -1
    ) {
      return 'badge-danger';
    }
    if (
      s.indexOf('diproses') !== -1 ||
      s.indexOf('dikonfirmasi') !== -1 ||
      s.indexOf('direservasi') !== -1 ||
      s.indexOf('reservasi') !== -1
    ) {
      return 'badge-info';
    }
    return 'badge-neutral';
  }

  function renderStatusBadge(label) {
    var cls = getStatusBadgeClass(label);
    return '<span class="badge-status ' + cls + '">' + escapeHtml(label) + '</span>';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function addAuditLog(action, target, detail) {
    var roleCfg = RoleManager.getCurrentRoleConfig();
    var now = new Date();
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    var ts = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' +
      pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());

    var entry = {
      id: 'LOG-' + (1000 + window.NPP_ERP_DATA.auditLogs.length + 1),
      timestamp: ts,
      user: roleCfg.userName,
      role: roleCfg.code,
      action: action,
      target: target,
      detail: detail
    };
    window.NPP_ERP_DATA.auditLogs.unshift(entry);
    saveDatabase(window.NPP_ERP_DATA);
  }

  function showToast(message) {
    var toast = document.getElementById('erpGlobalToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'erpGlobalToast';
      toast.className = 'erp-toast';
      document.body.appendChild(toast);
    }
    toast.innerHTML =
      '<div class="erp-toast-icon">' +
      '  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
      '    <path d="M20 6 9 17l-5-5"/>' +
      '  </svg>' +
      '</div>' +
      '<span>' + escapeHtml(message) + '</span>';
    toast.classList.add('erp-toast-visible');
    if (toast._timer) clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      toast.classList.remove('erp-toast-visible');
    }, 3400);
  }

  function showConfirmAlert(options) {
    var modal = document.getElementById('erpGlobalConfirmModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'erpGlobalConfirmModal';
      modal.className = 'erp-modal-overlay';
      modal.setAttribute('aria-hidden', 'true');
      document.body.appendChild(modal);
    }

    var type = options.type || 'warning';
    var title = options.title || 'Konfirmasi Tindakan';
    var message = options.message || 'Apakah Anda yakin ingin melanjutkan tindakan ini?';
    var confirmText = options.confirmText || 'Konfirmasi';
    var cancelText = options.cancelText || 'Batal';
    var confirmBtnClass = options.confirmClass || (type === 'success' ? 'btn-erp-success' : (type === 'danger' ? 'btn-erp-danger' : 'btn-erp-primary'));

    var iconSvg = '';
    if (type === 'success') {
      iconSvg = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
    } else if (type === 'danger') {
      iconSvg = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    } else {
      iconSvg = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    }

    modal.innerHTML =
      '<div class="erp-confirm-card" role="dialog" aria-modal="true">' +
      '  <div class="erp-confirm-icon erp-confirm-icon-' + type + '">' + iconSvg + '</div>' +
      '  <div class="erp-confirm-text">' +
      '    <h3 class="erp-confirm-title">' + escapeHtml(title) + '</h3>' +
      '    <p class="erp-confirm-desc">' + escapeHtml(message) + '</p>' +
      '  </div>' +
      '  <div class="erp-confirm-actions">' +
      '    <button type="button" class="btn-erp btn-confirm-cancel">' + escapeHtml(cancelText) + '</button>' +
      '    <button type="button" class="btn-erp ' + confirmBtnClass + ' btn-confirm-ok">' + escapeHtml(confirmText) + '</button>' +
      '  </div>' +
      '</div>';

    modal.classList.add('modal-open');

    var onKeydown = function (e) {
      if (e.key === 'Escape' || e.keyCode === 27) {
        closeModal();
      }
    };

    var closeModal = function () {
      modal.classList.remove('modal-open');
      document.removeEventListener('keydown', onKeydown);
    };

    document.addEventListener('keydown', onKeydown);

    var cancelBtn = modal.querySelector('.btn-confirm-cancel');
    var okBtn = modal.querySelector('.btn-confirm-ok');

    if (cancelBtn) {
      cancelBtn.addEventListener('click', closeModal);
    }

    if (okBtn) {
      okBtn.addEventListener('click', function () {
        closeModal();
        if (typeof options.onConfirm === 'function') {
          options.onConfirm();
        }
      });
      setTimeout(function () {
        try { okBtn.focus(); } catch (e) {}
      }, 50);
    }

    modal.onclick = function (e) {
      if (e.target === modal) closeModal();
    };
  }

  /* ==========================================================================
     4B. THEME MANAGER (DARK / LIGHT MODE DENGAN PERSISTENCE & SOFT EYE-CARE)
     ========================================================================== */
  var ThemeManager = {
    STORAGE_KEY: STORAGE_KEY_THEME,

    getSavedTheme: function () {
      try {
        var saved = localStorage.getItem(this.STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') return saved;
      } catch (e) {}
      return 'light';
    },

    setTheme: function (theme) {
      if (theme !== 'dark' && theme !== 'light') theme = 'light';
      document.documentElement.setAttribute('data-theme', theme);
      try {
        localStorage.setItem(this.STORAGE_KEY, theme);
      } catch (e) {}
      this.updateToggles(theme);
    },

    toggle: function () {
      var current = document.documentElement.getAttribute('data-theme') || this.getSavedTheme();
      var next = current === 'dark' ? 'light' : 'dark';
      this.setTheme(next);
      return next;
    },

    updateToggles: function (theme) {
      var toggles = document.querySelectorAll('.erp-theme-toggle');
      toggles.forEach(function (btn) {
        var isDark = theme === 'dark';
        btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
        btn.setAttribute('title', isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap');
        btn.setAttribute('aria-label', isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap');
      });
    },

    init: function () {
      var theme = this.getSavedTheme();
      this.setTheme(theme);

      var topbarRights = document.querySelectorAll('.erp-topbar-right');
      var self = this;

      topbarRights.forEach(function (wrap) {
        var existingBtn = wrap.querySelector('.erp-theme-toggle');
        if (!existingBtn) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'erp-theme-toggle';
          btn.id = 'erpThemeToggle';
          btn.setAttribute('aria-label', theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap');
          btn.setAttribute('title', theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap');
          btn.innerHTML =
            '<svg class="erp-theme-icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
            '<circle cx="12" cy="12" r="5" />' +
            '<line x1="12" y1="1" x2="12" y2="3" />' +
            '<line x1="12" y1="21" x2="12" y2="23" />' +
            '<line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />' +
            '<line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />' +
            '<line x1="1" y1="12" x2="3" y2="12" />' +
            '<line x1="21" y1="12" x2="23" y2="12" />' +
            '<line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />' +
            '<line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />' +
            '</svg>' +
            '<svg class="erp-theme-icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
            '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />' +
            '</svg>';

          btn.addEventListener('click', function () {
            self.toggle();
          });

          wrap.appendChild(btn);
        } else {
          existingBtn.addEventListener('click', function () {
            self.toggle();
          });
        }
      });

      this.updateToggles(theme);
    }
  };

  /* ==========================================================================
     5. ROLE MANAGER (RBAC 3 PERAN & SINKRONISASI UI REAL-TIME)
     ========================================================================== */
  var RoleManager = {
    listeners: [],

    getCurrentSession: function () {
      if (isPageReload()) {
        var def = ROLE_CONFIG['Super Admin'];
        var resetSession = {
          role: def.code,
          email: def.email,
          userName: def.userName,
          loginAt: new Date().toISOString()
        };
        try {
          localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(resetSession));
        } catch (e) {
          /* ignore */
        }
        return resetSession;
      }
      try {
        var raw = localStorage.getItem(STORAGE_KEY_SESSION);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.role && ROLE_CONFIG[parsed.role]) {
            return parsed;
          }
        }
      } catch (e) {
        /* ignore */
      }
      var def = ROLE_CONFIG['Super Admin'];
      return {
        role: def.code,
        email: def.email,
        userName: def.userName,
        loginAt: new Date().toISOString()
      };
    },

    getCurrentRoleConfig: function () {
      var session = this.getCurrentSession();
      return ROLE_CONFIG[session.role] || ROLE_CONFIG['Super Admin'];
    },

    setRole: function (roleCode) {
      var cfg = ROLE_CONFIG[roleCode] || ROLE_CONFIG['Super Admin'];
      var session = {
        role: cfg.code,
        email: cfg.email,
        userName: cfg.userName,
        loginAt: new Date().toISOString()
      };
      try {
        localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(session));
      } catch (e) {
        /* ignore */
      }
      this.applyRoleToDOM();
      this.listeners.forEach(function (fn) {
        try { fn(cfg); } catch (err) { console.error(err); }
      });
      showToast('Peran aktif diubah ke: ' + cfg.display + ' (' + cfg.userName + ')');
    },

    onChange: function (callback) {
      if (typeof callback === 'function') {
        this.listeners.push(callback);
      }
    },

    applyRoleToDOM: function () {
      var cfg = this.getCurrentRoleConfig();

      // 1. Toggle class proteksi harga pada body jika role tidak berhak melihat harga
      if (!cfg.canViewPrice) {
        document.body.classList.add('role-gudang-active');
      } else {
        document.body.classList.remove('role-gudang-active');
      }

      // 2. Sinkronisasi Dropdown Role Switcher di Topbar
      var switcher = document.getElementById('erpRoleSwitcher');
      if (switcher && switcher.value !== cfg.code) {
        switcher.value = cfg.code;
      }

      // 3. Sinkronisasi Nama & Email Pegawai di Sidebar / Topbar
      var userNameEl = document.getElementById('erpActiveUserName');
      if (userNameEl) userNameEl.textContent = cfg.userName;

      var userEmailEl = document.getElementById('erpActiveUserEmail');
      if (userEmailEl) userEmailEl.textContent = cfg.email;

      var roleBadgeEl = document.getElementById('erpActiveRoleTag');
      if (roleBadgeEl) roleBadgeEl.textContent = cfg.display;

      // 4. Sinkronisasi Banner Status Peran Aktif
      var bannerTitle = document.getElementById('erpRoleBannerTitle');
      var bannerDesc = document.getElementById('erpRoleBannerDesc');
      var bannerChip = document.getElementById('erpRoleRestrictionChip');
      if (bannerTitle) bannerTitle.textContent = cfg.bannerTitle;
      if (bannerDesc) bannerDesc.textContent = cfg.bannerDesc;
      if (bannerChip) bannerChip.textContent = cfg.restrictionText;

      // 5. Sembunyikan menu Penagihan & Invoice pada Sidebar jika role tidak memiliki hak akses keuangan
      var billingNavItems = document.querySelectorAll('[data-nav-module="billing"]');
      billingNavItems.forEach(function (el) {
        el.classList.toggle('erp-hidden', !cfg.canAccessBilling);
      });

      // 6. Toggle elemen dengan atribut data-rbac-approver-only
      var approveOnlyEls = document.querySelectorAll('[data-rbac-approver-only="true"]');
      approveOnlyEls.forEach(function (el) {
        el.classList.toggle('erp-hidden', !cfg.canApprove);
      });
    },

    initTopbarSwitcher: function () {
      var self = this;
      var switcher = document.getElementById('erpRoleSwitcher');
      if (switcher) {
        var current = this.getCurrentRoleConfig();
        switcher.value = current.code;
        switcher.addEventListener('change', function () {
          self.setRole(switcher.value);
        });
      }

      // Mobile sidebar toggle
      var mobileToggle = document.getElementById('erpMobileMenuBtn');
      var sidebar = document.getElementById('erpSidebar');
      var backdrop = document.getElementById('erpSidebarBackdrop');

      var closeSidebar = function () {
        if (sidebar) sidebar.classList.remove('sidebar-open');
        if (backdrop) backdrop.classList.remove('backdrop-active');
        document.body.classList.remove('erp-drawer-open');
      };

      var toggleSidebar = function () {
        if (!sidebar) return;
        var willOpen = !sidebar.classList.contains('sidebar-open');
        sidebar.classList.toggle('sidebar-open', willOpen);
        if (backdrop) backdrop.classList.toggle('backdrop-active', willOpen);
        document.body.classList.toggle('erp-drawer-open', willOpen);
      };

      if (sidebar) {
        var brandBar = sidebar.querySelector('.erp-sidebar-brand');
        if (brandBar && !brandBar.querySelector('.erp-sidebar-close-btn')) {
          var closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.className = 'erp-sidebar-close-btn';
          closeBtn.setAttribute('aria-label', 'Tutup Navigasi');
          closeBtn.innerHTML =
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">' +
            '<line x1="18" y1="6" x2="6" y2="18"></line>' +
            '<line x1="6" y1="6" x2="18" y2="18"></line>' +
            '</svg>';
          closeBtn.addEventListener('click', closeSidebar);
          brandBar.appendChild(closeBtn);
        }
        sidebar.querySelectorAll('.erp-nav-link').forEach(function (link) {
          link.addEventListener('click', function () {
            if (window.innerWidth <= 1024) closeSidebar();
          });
        });
      }

      if (mobileToggle && sidebar) {
        mobileToggle.addEventListener('click', toggleSidebar);
      }
      if (backdrop && sidebar) {
        backdrop.addEventListener('click', closeSidebar);
      }
      document.addEventListener('keydown', function (e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && sidebar && sidebar.classList.contains('sidebar-open')) {
          closeSidebar();
        }
      });

      // Update badge jumlah antrean approval di sidebar
      this.updateSidebarCounters();
      this.applyRoleToDOM();
    },

    updateSidebarCounters: function () {
      var db = window.NPP_ERP_DATA;
      var pendingOrders = db.orders.filter(function (o) {
        return o.statusApproval === 'Menunggu Persetujuan';
      }).length;
      var criticalSkus = db.inventory.filter(function (item) {
        return item.tersedia <= item.minStok;
      }).length;
      var overdueInvoices = db.invoices.filter(function (inv) {
        return inv.status === 'Jatuh Tempo';
      }).length;

      var badgeOrders = document.getElementById('navBadgeOrders');
      if (badgeOrders) badgeOrders.textContent = pendingOrders > 0 ? pendingOrders + ' Pending' : db.orders.length;

      var badgeInv = document.getElementById('navBadgeInventory');
      if (badgeInv) badgeInv.textContent = criticalSkus > 0 ? criticalSkus + ' Kritis' : db.inventory.length + ' SKU';

      var badgeBilling = document.getElementById('navBadgeBilling');
      if (badgeBilling) badgeBilling.textContent = overdueInvoices > 0 ? overdueInvoices + ' Overdue' : db.invoices.length;
    }
  };

  /* ==========================================================================
     6. TABLE ENGINE (REUSABLE SEARCH, MULTI-FILTER & CLEAN PAGINATION)
     ========================================================================== */
  function TableEngine(options) {
    this.getData = options.getData || function () { return []; };
    this.renderRow = options.renderRow;
    this.tbodyId = options.tbodyId;
    this.paginationId = options.paginationId;
    this.searchInputId = options.searchInputId;
    this.pageSizeSelectId = options.pageSizeSelectId;
    this.filters = options.filters || []; // [{ selectId: '...', match: function(item, val) }]
    this.searchFn = options.searchFn || function () { return true; };
    this.emptyMessage = options.emptyMessage || 'Tidak ada data yang sesuai dengan kriteria pencarian.';
    this.colSpan = options.colSpan || 8;
    this.currentPage = 1;
    this.pageSize = options.defaultPageSize || 5;
    this.onAfterRender = options.onAfterRender || null;

    this.bindControls();
  }

  TableEngine.prototype.bindControls = function () {
    var self = this;

    if (this.searchInputId) {
      var searchEl = document.getElementById(this.searchInputId);
      if (searchEl) {
        searchEl.addEventListener('input', function () {
          self.currentPage = 1;
          self.render();
        });
      }
    }

    if (this.pageSizeSelectId) {
      var sizeEl = document.getElementById(this.pageSizeSelectId);
      if (sizeEl) {
        sizeEl.value = String(this.pageSize);
        sizeEl.addEventListener('change', function () {
          self.pageSize = parseInt(sizeEl.value, 10) || 5;
          self.currentPage = 1;
          self.render();
        });
      }
    }

    this.filters.forEach(function (f) {
      var sel = document.getElementById(f.selectId);
      if (sel) {
        sel.addEventListener('change', function () {
          self.currentPage = 1;
          self.render();
        });
      }
    });
  };

  TableEngine.prototype.getFilteredData = function () {
    var raw = this.getData() || [];
    var query = '';
    if (this.searchInputId) {
      var sEl = document.getElementById(this.searchInputId);
      if (sEl) query = sEl.value.trim().toLowerCase();
    }

    var activeFilters = this.filters.map(function (f) {
      var el = document.getElementById(f.selectId);
      return {
        val: el ? el.value : 'ALL',
        match: f.match
      };
    });

    var self = this;
    return raw.filter(function (item) {
      if (query && !self.searchFn(item, query)) {
        return false;
      }
      for (var i = 0; i < activeFilters.length; i++) {
        var af = activeFilters[i];
        if (af.val && af.val !== 'ALL') {
          if (!af.match(item, af.val)) return false;
        }
      }
      return true;
    });
  };

  TableEngine.prototype.render = function () {
    var tbody = document.getElementById(this.tbodyId);
    if (!tbody) return;

    var filtered = this.getFilteredData();
    var totalItems = filtered.length;
    var totalPages = Math.max(1, Math.ceil(totalItems / this.pageSize));
    if (this.currentPage > totalPages) this.currentPage = totalPages;
    if (this.currentPage < 1) this.currentPage = 1;

    var startIdx = (this.currentPage - 1) * this.pageSize;
    var endIdx = Math.min(startIdx + this.pageSize, totalItems);
    var pageItems = filtered.slice(startIdx, endIdx);

    if (pageItems.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="' + this.colSpan + '" class="erp-empty-state">' +
        escapeHtml(this.emptyMessage) +
        '</td></tr>';
    } else {
      var htmlRows = [];
      for (var i = 0; i < pageItems.length; i++) {
        htmlRows.push(this.renderRow(pageItems[i], startIdx + i));
      }
      tbody.innerHTML = htmlRows.join('');
    }

    this.renderPagination(totalItems, startIdx, endIdx, totalPages);
    syncResponsiveTableLabels(tbody.closest('table'));

    if (typeof this.onAfterRender === 'function') {
      this.onAfterRender(pageItems, totalItems);
    }
  };

  function syncResponsiveTableLabels(root) {
    var scope = root || document;
    var tables = [];
    if (scope.nodeType === 1 && scope.matches && scope.matches('table.erp-table, table.erp-doc-table')) {
      tables = [scope];
    } else if (scope.querySelectorAll) {
      tables = scope.querySelectorAll('table.erp-table, table.erp-doc-table');
    }
    Array.prototype.forEach.call(tables, function (tbl) {
      var ths = tbl.querySelectorAll('thead th');
      if (!ths || ths.length === 0) return;
      var headers = Array.prototype.map.call(ths, function (th) {
        return (th.textContent || '').replace(/\s+/g, ' ').trim();
      });
      var rows = tbl.querySelectorAll('tbody tr');
      Array.prototype.forEach.call(rows, function (tr) {
        var tds = tr.children;
        for (var i = 0; i < tds.length; i++) {
          var td = tds[i];
          if (!td || td.tagName !== 'TD') continue;
          if (td.hasAttribute('colspan')) {
            td.classList.add('cell-mobile-empty');
            continue;
          }
          var label = headers[i] || '';
          if (!td.hasAttribute('data-label') && label) {
            td.setAttribute('data-label', label);
          }
          var effectiveLabel = td.getAttribute('data-label') || label;
          if (effectiveLabel === '#' || /^no\.?$/i.test(effectiveLabel)) {
            td.classList.add('cell-mobile-num');
          } else if (/^aksi/i.test(effectiveLabel)) {
            td.classList.add('cell-mobile-actions');
          } else if (/(pelanggan|nama\s*&\s*jabatan|nama produk|deskripsi|rincian|alamat|email|berkas|spesifikasi|petugas|rekening|prinsipal|vendor)/i.test(effectiveLabel)) {
            td.classList.add('cell-mobile-wide');
          }
        }
      });
    });
  }

  TableEngine.prototype.renderPagination = function (totalItems, startIdx, endIdx, totalPages) {
    var container = document.getElementById(this.paginationId);
    if (!container) return;

    if (totalItems === 0) {
      container.innerHTML = '';
      return;
    }

    var pageButtons = [];
    var prevDisabled = this.currentPage <= 1 ? ' disabled' : '';
    pageButtons.push(
      '<button type="button" class="erp-page-btn erp-page-btn-nav" data-page="' + (this.currentPage - 1) + '"' + prevDisabled + ' aria-label="Halaman Sebelumnya">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"></polyline></svg>' +
      '<span>Sebelumnya</span>' +
      '</button>'
    );

    for (var p = 1; p <= totalPages; p++) {
      var activeCls = p === this.currentPage ? ' erp-page-btn-active' : '';
      pageButtons.push(
        '<button type="button" class="erp-page-btn' + activeCls + '" data-page="' + p + '">' + p + '</button>'
      );
    }

    var nextDisabled = this.currentPage >= totalPages ? ' disabled' : '';
    pageButtons.push(
      '<button type="button" class="erp-page-btn erp-page-btn-nav" data-page="' + (this.currentPage + 1) + '"' + nextDisabled + ' aria-label="Halaman Berikutnya">' +
      '<span>Berikutnya</span>' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"></polyline></svg>' +
      '</button>'
    );

    container.innerHTML = '<div class="erp-pagination-controls">' + pageButtons.join('') + '</div>';

    var self = this;
    var btns = container.querySelectorAll('.erp-page-btn');
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        var targetPage = parseInt(btn.getAttribute('data-page'), 10);
        if (!isNaN(targetPage) && targetPage >= 1 && targetPage <= totalPages) {
          self.currentPage = targetPage;
          self.render();
        }
      });
    });
  };

  /* ==========================================================================
     7. DASHBOARD CONTROLLER (KHUSUS HALAMAN internal/index.html)
     ========================================================================== */
  var DashboardController = {
    ordersTable: null,
    stockTable: null,

    init: function () {
      if (!document.getElementById('erpDashboardPage')) return;

      var self = this;
      this.renderKPIs();
      this.renderQuickApprovalPanel();
      this.renderStockSummaryStrip();
      this.initOrdersTable();
      this.initStockTable();
      this.bindOrderDetailModal();

      // Re-render semua bagian saat Role diubah lewat Role Switcher
      RoleManager.onChange(function () {
        self.renderKPIs();
        self.renderQuickApprovalPanel();
        self.renderStockSummaryStrip();
        if (self.ordersTable) self.ordersTable.render();
        if (self.stockTable) self.stockTable.render();
      });
    },

    renderKPIs: function () {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();

      // 1. Pesanan Aktif
      var activeOrders = db.orders.filter(function (o) {
        return o.statusOrder !== 'Selesai' && o.statusOrder !== 'Dibatalkan';
      });
      var kpiActiveOrdersVal = document.getElementById('kpiActiveOrdersVal');
      var kpiActiveOrdersSub = document.getElementById('kpiActiveOrdersSub');
      if (kpiActiveOrdersVal) kpiActiveOrdersVal.textContent = activeOrders.length + ' PO Aktif';
      if (kpiActiveOrdersSub) kpiActiveOrdersSub.textContent = 'Dari total ' + db.orders.length + ' PO Pelanggan B2B';

      // 2. Omset Bulan Berjalan (Disembunyikan otomatis bila role = Gudang)
      var novOrders = db.orders.filter(function (o) {
        return o.orderDate.indexOf('2026-11') === 0;
      });
      var totalOmsetNov = novOrders.reduce(function (acc, o) { return acc + (o.total || 0); }, 0);
      var totalDeliveredReady = db.deliveries.length;

      var kpiOmsetLabel = document.getElementById('kpiOmsetLabel');
      var kpiOmsetVal = document.getElementById('kpiOmsetVal');
      var kpiOmsetSub = document.getElementById('kpiOmsetSub');

      if (!roleCfg.canViewPrice) {
        if (kpiOmsetLabel) kpiOmsetLabel.textContent = 'Realisasi Surat Jalan';
        if (kpiOmsetVal) kpiOmsetVal.textContent = totalDeliveredReady + ' Pengiriman';
        if (kpiOmsetSub) kpiOmsetSub.textContent = 'Mode Operasional: Nilai Rupiah disembunyikan';
      } else {
        if (kpiOmsetLabel) kpiOmsetLabel.textContent = 'Omset Bulan Berjalan';
        if (kpiOmsetVal) kpiOmsetVal.textContent = formatRupiah(totalOmsetNov);
        if (kpiOmsetSub) kpiOmsetSub.textContent = novOrders.length + ' PO masuk periode November 2026';
      }

      // 3. Antrean Approval
      var pendingSO = (db.orders || []).filter(function (o) { return o.statusApproval === 'Menunggu Persetujuan'; }).length;
      var kpiApprovalVal = document.getElementById('kpiApprovalVal');
      var kpiApprovalSub = document.getElementById('kpiApprovalSub');
      if (kpiApprovalVal) kpiApprovalVal.textContent = pendingSO + ' Dokumen';
      if (kpiApprovalSub) kpiApprovalSub.textContent = pendingSO + ' PO Pelanggan Menunggu Otorisasi';

      // 4. Alert Stok Kritis
      var criticalSkus = db.inventory.filter(function (item) {
        return item.tersedia <= item.minStok;
      });
      var kpiCriticalVal = document.getElementById('kpiCriticalVal');
      var kpiCriticalSub = document.getElementById('kpiCriticalSub');
      if (kpiCriticalVal) kpiCriticalVal.textContent = criticalSkus.length + ' SKU Kritis';
      if (kpiCriticalSub) kpiCriticalSub.textContent = 'Stok Tersedia di bawah batas minimum';

      // 5. Piutang Jatuh Tempo (Atau Total Kuota Reservasi bila role tidak berhak melihat finansial)
      var overdueInvs = db.invoices.filter(function (inv) { return inv.status === 'Jatuh Tempo'; });
      var overdueSum = overdueInvs.reduce(function (acc, inv) { return acc + (inv.total - inv.paidAmount); }, 0);
      var totalReservedUnits = db.inventory.reduce(function (acc, i) { return acc + i.reservasi; }, 0);

      var kpiReceivableLabel = document.getElementById('kpiReceivableLabel');
      var kpiReceivableVal = document.getElementById('kpiReceivableVal');
      var kpiReceivableSub = document.getElementById('kpiReceivableSub');

      if (!roleCfg.canViewPrice) {
        if (kpiReceivableLabel) kpiReceivableLabel.textContent = 'Total Unit Direservasi';
        if (kpiReceivableVal) kpiReceivableVal.textContent = totalReservedUnits + ' Unit/Cell';
        if (kpiReceivableSub) kpiReceivableSub.textContent = 'Terkunci untuk pesanan aktif pelanggan';
      } else {
        if (kpiReceivableLabel) kpiReceivableLabel.textContent = 'Piutang Jatuh Tempo';
        if (kpiReceivableVal) kpiReceivableVal.textContent = formatRupiah(overdueSum);
        if (kpiReceivableSub) kpiReceivableSub.textContent = overdueInvs.length + ' Invoice melewati batas termin';
      }
    },

    renderQuickApprovalPanel: function () {
      var container = document.getElementById('quickApprovalList');
      if (!container) return;

      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();

      var pendingOrders = db.orders.filter(function (o) {
        return o.statusApproval === 'Menunggu Persetujuan';
      });

      if (pendingOrders.length === 0) {
        container.innerHTML =
          '<div class="approval-item">' +
          '<div class="approval-item-top">' +
          '<span class="approval-item-id">Semua Dokumen Terotorisasi</span>' +
          '</div>' +
          '<div class="approval-item-meta">Tidak ada antrean PO Pelanggan yang menunggu persetujuan saat ini.</div>' +
          '</div>';
        return;
      }

      var self = this;
      var html = pendingOrders.map(function (o) {
        var priceText = roleCfg.canViewPrice ? formatRupiah(o.total) : 'Nominal Terproteksi';
        var actionButtons = roleCfg.canApprove
          ? '<div class="approval-item-actions">' +
            '<button type="button" class="btn-erp btn-erp-success btn-erp-sm" data-approve-so="' + o.id + '">Setujui PO</button>' +
            '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-reject-so="' + o.id + '">Tolak</button>' +
            '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-detail-so="' + o.id + '">Detail</button>' +
            '</div>'
          : '<div class="approval-item-actions">' +
            '<span class="badge-status badge-warning">Menunggu Otorisasi Super Admin</span>' +
            '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-detail-so="' + o.id + '">Lihat Rincian</button>' +
            '</div>';

        return (
          '<div class="approval-item">' +
          '<div class="approval-item-top">' +
          '<span class="approval-item-id">' + escapeHtml(o.id) + ' • ' + escapeHtml(o.clientPoNumber) + '</span>' +
          '<span class="approval-item-value">' + priceText + '</span>' +
          '</div>' +
          '<div class="approval-item-client">' + escapeHtml(o.customerName) + '</div>' +
          '<div class="approval-item-meta">Termin: ' + escapeHtml(o.paymentTerm) + ' • Target Kirim: ' + escapeHtml(o.deliveryTarget) + '</div>' +
          actionButtons +
          '</div>'
        );
      }).join('');

      container.innerHTML = html;

      // Bind tombol Setujui / Tolak / Detail
      container.querySelectorAll('[data-approve-so]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var soId = btn.getAttribute('data-approve-so');
          self.handleOrderApproval(soId, 'Disetujui');
        });
      });

      container.querySelectorAll('[data-reject-so]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var soId = btn.getAttribute('data-reject-so');
          self.handleOrderApproval(soId, 'Ditolak');
        });
      });

      container.querySelectorAll('[data-detail-so]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var soId = btn.getAttribute('data-detail-so');
          self.openOrderDetailModal(soId);
        });
      });
    },

    handleOrderApproval: function (soId, newStatus) {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      if (!roleCfg.canApprove) {
        showToast('Akses ditolak: Hanya Super Admin yang dapat mengotorisasi PO.');
        return;
      }

      var db = window.NPP_ERP_DATA;
      var order = db.orders.find(function (o) { return o.id === soId; });
      if (!order) return;

      var self = this;
      var isApprove = newStatus === 'Disetujui';
      showConfirmAlert({
        type: isApprove ? 'success' : 'danger',
        title: isApprove ? 'Setujui Pesanan ' + order.id : 'Tolak Pesanan ' + order.id,
        message: isApprove
          ? 'Otorisasi pesanan ' + order.customerName + ' dengan nilai ' + formatMoneyRBAC(order.total, false) + '? Pesanan akan dilanjutkan ke pemrosesan gudang.'
          : 'Tolak pengajuan pesanan ' + order.customerName + '? Status pesanan akan ditangguhkan dan memerlukan evaluasi ulang.',
        confirmText: isApprove ? 'Setujui' : 'Tolak',
        confirmClass: isApprove ? 'btn-erp-success' : 'btn-erp-danger',
        onConfirm: function () {
          order.statusApproval = newStatus;
          if (newStatus === 'Disetujui') {
            order.statusOrder = 'Diproses';
            if (order.statusPemenuhan === 'Stok Direservasi') {
              order.statusPengiriman = 'Siap Kirim Gudang';
            }
          } else if (newStatus === 'Ditolak') {
            order.statusOrder = 'Ditangguhkan';
          }

          saveDatabase(db);
          addAuditLog(
            newStatus === 'Disetujui' ? 'APPROVE_SO' : 'REJECT_SO',
            order.id,
            'Mengubah status persetujuan ' + order.id + ' (' + order.customerName + ') menjadi: ' + newStatus
          );

          RoleManager.updateSidebarCounters();
          self.renderKPIs();
          self.renderQuickApprovalPanel();
          if (self.ordersTable) self.ordersTable.render();
          showToast('Dokumen ' + order.id + ' berhasil ' + (isApprove ? 'disetujui.' : 'ditolak.'), isApprove ? 'success' : 'info');
        }
      });
    },

    renderStockSummaryStrip: function () {
      if (!document.getElementById('sumStokFisik')) return;
      var db = window.NPP_ERP_DATA;
      var totals = db.inventory.reduce(function (acc, item) {
        acc.fisik += item.fisik;
        acc.tertahan += item.tertahan;
        acc.layak += item.layak;
        acc.reservasi += item.reservasi;
        acc.tersedia += item.tersedia;
        return acc;
      }, { fisik: 0, tertahan: 0, layak: 0, reservasi: 0, tersedia: 0 });

      var elFisik = document.getElementById('sumStokFisik');
      var elTertahan = document.getElementById('sumStokTertahan');
      var elLayak = document.getElementById('sumStokLayak');
      var elReservasi = document.getElementById('sumStokReservasi');
      var elTersedia = document.getElementById('sumStokTersedia');

      if (elFisik) elFisik.textContent = totals.fisik + ' Unit';
      if (elTertahan) elTertahan.textContent = totals.tertahan + ' Unit';
      if (elLayak) elLayak.textContent = totals.layak + ' Unit';
      if (elReservasi) elReservasi.textContent = totals.reservasi + ' Unit';
      if (elTersedia) elTersedia.textContent = totals.tersedia + ' Unit';
    },

    initOrdersTable: function () {
      var self = this;
      this.ordersTable = new TableEngine({
        tbodyId: 'dashboardOrdersTbody',
        paginationId: 'dashboardOrdersPagination',
        searchInputId: 'dashboardOrdersSearch',
        pageSizeSelectId: 'dashboardOrdersPageSize',
        defaultPageSize: 5,
        colSpan: 9,
        getData: function () {
          return window.NPP_ERP_DATA.orders;
        },
        searchFn: function (order, q) {
          return (
            order.id.toLowerCase().indexOf(q) !== -1 ||
            order.clientPoNumber.toLowerCase().indexOf(q) !== -1 ||
            order.customerName.toLowerCase().indexOf(q) !== -1 ||
            (order.orderDate && order.orderDate.toLowerCase().indexOf(q) !== -1) ||
            order.statusOrder.toLowerCase().indexOf(q) !== -1 ||
            order.statusApproval.toLowerCase().indexOf(q) !== -1
          );
        },
        filters: [
          {
            selectId: 'filterOrderApproval',
            match: function (order, val) {
              return order.statusApproval === val;
            }
          },
          {
            selectId: 'filterOrderDelivery',
            match: function (order, val) {
              return order.statusPengiriman === val;
            }
          },
          {
            selectId: 'filterOrderBilling',
            match: function (order, val) {
              return order.statusPenagihan === val;
            }
          }
        ],
        renderRow: function (order) {
          var roleCfg = RoleManager.getCurrentRoleConfig();
          var canApproveNow = roleCfg.canApprove && order.statusApproval === 'Menunggu Persetujuan';

          var actionBtns =
            '<div class="erp-action-btns">' +
            '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-view-order="' + order.id + '">Rincian</button>' +
            (canApproveNow
              ? '<button type="button" class="btn-erp btn-erp-success btn-erp-sm" data-quick-approve="' + order.id + '">Setujui</button>'
              : '') +
            '</div>';

          return (
            '<tr>' +
            '<td>' + escapeHtml(order.orderDate || '-') + '</td>' +
            '<td><span class="cell-client">' + escapeHtml(order.customerName) + '</span></td>' +
            '<td class="col-financial"><span class="cell-money">' + formatMoneyRBAC(order.total, false) + '</span></td>' +
            '<td>' + renderStatusBadge(order.statusOrder) + '</td>' +
            '<td>' + renderStatusBadge(order.statusApproval) + '</td>' +
            '<td>' + renderStatusBadge(order.statusPemenuhan) + '</td>' +
            '<td>' + renderStatusBadge(order.statusPengiriman) + '</td>' +
            '<td class="col-financial">' + renderStatusBadge(order.statusPenagihan) + '</td>' +
            '<td>' + actionBtns + '</td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('dashboardOrdersTbody');
          if (!tbody) return;

          tbody.querySelectorAll('[data-view-order]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.openOrderDetailModal(btn.getAttribute('data-view-order'));
            });
          });

          tbody.querySelectorAll('[data-quick-approve]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.handleOrderApproval(btn.getAttribute('data-quick-approve'), 'Disetujui');
            });
          });
        }
      });

      this.ordersTable.render();
    },

    initStockTable: function () {
      if (!document.getElementById('dashboardStockTbody')) return;
      this.stockTable = new TableEngine({
        tbodyId: 'dashboardStockTbody',
        paginationId: 'dashboardStockPagination',
        searchInputId: 'dashboardStockSearch',
        pageSizeSelectId: 'dashboardStockPageSize',
        defaultPageSize: 5,
        colSpan: 9,
        getData: function () {
          return window.NPP_ERP_DATA.inventory;
        },
        searchFn: function (item, q) {
          return (
            item.sku.toLowerCase().indexOf(q) !== -1 ||
            item.name.toLowerCase().indexOf(q) !== -1 ||
            item.category.toLowerCase().indexOf(q) !== -1 ||
            item.rack.toLowerCase().indexOf(q) !== -1
          );
        },
        filters: [
          {
            selectId: 'filterStockCategory',
            match: function (item, val) {
              return item.category === val;
            }
          },
          {
            selectId: 'filterStockHealth',
            match: function (item, val) {
              if (val === 'KRITIS') return item.tersedia <= item.minStok;
              if (val === 'AMAN') return item.tersedia > item.minStok;
              return true;
            }
          }
        ],
        renderRow: function (item) {
          var isCritical = item.tersedia <= item.minStok;
          var statusBadge = isCritical
            ? '<span class="badge-status badge-danger">Stok Kritis (Min ' + item.minStok + ')</span>'
            : '<span class="badge-status badge-success">Stok Aman</span>';

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(item.sku) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(item.name) + '</span></td>' +
            '<td><strong>' + item.fisik + '</strong> ' + escapeHtml(item.unit) + '</td>' +
            '<td>' +
            (item.tertahan > 0
              ? '<span class="badge-status badge-danger">' + item.tertahan + ' Hold</span>'
              : '0') +
            '</td>' +
            '<td><strong>' + item.layak + '</strong> ' + escapeHtml(item.unit) + '</td>' +
            '<td><span class="badge-status badge-info">' + item.reservasi + ' Unit</span></td>' +
            '<td><strong class="cell-stock-available">' + item.tersedia + ' ' + escapeHtml(item.unit) + '</strong></td>' +
            '<td class="col-financial"><span class="cell-money">' + formatMoneyRBAC(item.sellPrice, false) + '</span></td>' +
            '<td>' + statusBadge + '</td>' +
            '</tr>'
          );
        }
      });

      this.stockTable.render();
    },

    bindOrderDetailModal: function () {
      var modal = document.getElementById('orderDetailModal');
      var closeBtn = document.getElementById('closeOrderDetailModal');
      var closeFooterBtn = document.getElementById('closeOrderDetailFooterBtn');

      var closeModal = function () {
        if (modal) modal.classList.remove('modal-open');
      };

      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      if (closeFooterBtn) closeFooterBtn.addEventListener('click', closeModal);
      if (modal) {
        modal.addEventListener('click', function (e) {
          if (e.target === modal) closeModal();
        });
      }
    },

    openOrderDetailModal: function (soId) {
      var modal = document.getElementById('orderDetailModal');
      if (!modal) {
        window.location.href = 'orders-detail.html?id=' + encodeURIComponent(soId);
        return;
      }
      var body = document.getElementById('orderDetailModalBody');
      var title = document.getElementById('orderDetailModalTitle');
      var approveBtn = document.getElementById('modalApproveOrderBtn');
      if (!modal || !body) return;

      var db = window.NPP_ERP_DATA;
      var order = db.orders.find(function (o) { return o.id === soId; });
      if (!order) return;

      var roleCfg = RoleManager.getCurrentRoleConfig();
      if (title) title.textContent = 'Rincian Pesanan Pelanggan — ' + order.id;

      var rowsHtml = order.items.map(function (item, idx) {
        var subtotal = item.qty * item.price;
        return (
          '<tr>' +
          '<td>' + (idx + 1) + '</td>' +
          '<td><span class="cell-code">' + escapeHtml(item.sku) + '</span></td>' +
          '<td><strong>' + escapeHtml(item.name) + '</strong></td>' +
          '<td>' + item.qty + ' ' + escapeHtml(item.unit) + '</td>' +
          '<td>' + formatMoneyRBAC(item.price, false) + '</td>' +
          '<td><strong>' + formatMoneyRBAC(subtotal, false) + '</strong></td>' +
          '</tr>'
        );
      }).join('');

      body.innerHTML =
        '<div class="erp-form-grid modal-grid-spaced">' +
        '<div class="erp-kpi-card">' +
        '<span class="erp-kpi-label">Pelanggan B2B</span>' +
        '<div class="modal-card-title-strong">' + escapeHtml(order.customerName) + '</div>' +
        '<span class="cell-subtext">Nomor PO Klien: ' + escapeHtml(order.clientPoNumber) + '</span>' +
        '<span class="cell-subtext">Berkas PO Asli: ' + escapeHtml(order.poFileName) + '</span>' +
        '</div>' +
        '<div class="erp-kpi-card">' +
        '<span class="erp-kpi-label">Jadwal & Termin Pembayaran</span>' +
        '<div class="modal-card-title-strong">Target Kirim: ' + escapeHtml(order.deliveryTarget) + '</div>' +
        '<span class="cell-subtext">Tanggal Order: ' + escapeHtml(order.orderDate) + ' • Termin: ' + escapeHtml(order.paymentTerm) + '</span>' +
        '<span class="cell-subtext">PIC Sales: ' + escapeHtml(order.salesPic) + '</span>' +
        '</div>' +
        '</div>' +
        '<div class="stock-formula-strip modal-five-dim-strip">' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Status Order</div>' + renderStatusBadge(order.statusOrder) + '</div>' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Status Approval</div>' + renderStatusBadge(order.statusApproval) + '</div>' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Pemenuhan Stok</div>' + renderStatusBadge(order.statusPemenuhan) + '</div>' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Pengiriman</div>' + renderStatusBadge(order.statusPengiriman) + '</div>' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Penagihan</div>' + renderStatusBadge(order.statusPenagihan) + '</div>' +
        '</div>' +
        '<div class="erp-table-wrap modal-table-spaced">' +
        '<table class="erp-table">' +
        '<thead><tr><th>No</th><th>SKU</th><th>Deskripsi Unit Industri</th><th>Qty</th><th>Harga Satuan</th><th>Subtotal</th></tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
        '</div>' +
        '<div class="erp-form-grid">' +
        '<div class="erp-kpi-card">' +
        '<span class="erp-kpi-label">Catatan Operasional & Proyek</span>' +
        '<p class="modal-notes-text">' + escapeHtml(order.notes || '-') + '</p>' +
        '</div>' +
        '<div class="erp-kpi-card">' +
        '<span class="erp-kpi-label">Ringkasan Nilai Transaksi</span>' +
        '<div class="modal-summary-row"><span>DPP:</span><strong>' + formatMoneyRBAC(order.dpp, false) + '</strong></div>' +
        '<div class="modal-summary-row"><span>PPN 11%:</span><strong>' + formatMoneyRBAC(order.ppn, false) + '</strong></div>' +
        '<div class="modal-summary-total"><span>Total Tagihan:</span><strong>' + formatMoneyRBAC(order.total, false) + '</strong></div>' +
        '</div>' +
        '</div>';

      var self = this;
      if (approveBtn) {
        if (roleCfg.canApprove && order.statusApproval === 'Menunggu Persetujuan') {
          approveBtn.classList.remove('erp-hidden');
          approveBtn.onclick = function () {
            self.handleOrderApproval(order.id, 'Disetujui');
            modal.classList.remove('modal-open');
          };
        } else {
          approveBtn.classList.add('erp-hidden');
        }
      }

      modal.classList.add('modal-open');
    }
  };

  /* ==========================================================================
     8. NORMALISASI DATA TAHAP 2 (5 DIMENSI PO & FIELD MASTER DATA)
     ========================================================================== */
  function derivePaymentStatus(order) {
    if (String(order.paymentTerm || '').toLowerCase() === 'lunas') return 'Lunas';
    if (order.statusPembayaran) return order.statusPembayaran;
    var bill = String(order.statusPenagihan || '');
    if (bill === 'Lunas') return 'Lunas';
    if (bill === 'Jatuh Tempo') return 'Jatuh Tempo';
    if (bill === 'Tagihan DP Terbit') return 'DP 30% Diterima';
    if (bill === 'Ditagih Sebagian') return 'Dibayar Sebagian';
    if (bill === 'Invoice Terbit') return 'Menunggu Pembayaran';
    return 'Belum Dibayar';
  }

  function addMonthsToDateStr(dateStr, months) {
    if (!dateStr) return '';
    var parts = String(dateStr).split('-');
    var dt = parts.length === 3 ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])) : new Date(dateStr);
    if (isNaN(dt.getTime())) return '';
    dt.setMonth(dt.getMonth() + (Number(months) || 12));
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
  }

  function computeWarrantyStatus(warranty) {
    var today = new Date().toISOString().split('T')[0];
    if (warranty.endDate && today > warranty.endDate) return 'Kedaluwarsa';
    return 'Aktif';
  }

  function ensureDataSchema(db) {
    if (!db) return;

    // 0. Pastikan Manajemen Kategori & Sub-Kategori dinamis selalu ada
    if (!Array.isArray(db.categories) || db.categories.length === 0) {
      db.categories = [
        { id: 'CAT-01', name: 'Battery', subCategories: ['VRLA AGM', 'Deep Cycle', 'Front Terminal Telecom', 'OPzV Tubular Gel', 'LiFePO4 Rack'] },
        { id: 'CAT-02', name: 'Solar Panel', subCategories: ['Monocrystalline Half-Cut', 'Bifacial Industrial', 'Polycrystalline Utility'] },
        { id: 'CAT-03', name: 'Inverter', subCategories: ['Hybrid Solar Inverter', 'On-Grid 3-Phase', 'Off-Grid Pure Sine Wave'] },
        { id: 'CAT-04', name: 'Genset', subCategories: ['Silent Diesel 10-100 kVA', 'Open Type Heavy Duty', 'ATS / AMF Panel'] },
        { id: 'CAT-05', name: 'Stabilizer', subCategories: ['Servo 1-Phase', 'Servo 3-Phase Industrial', 'Isolation Transformer'] },
        { id: 'CAT-06', name: 'UPS', subCategories: ['Online 1-Phase Rack/Tower', 'Online 3-Phase Modular', 'Line Interactive'] }
      ];
    }

    // 1. Pastikan setiap PO Pelanggan memiliki 5 dimensi eksplisit termasuk statusPembayaran
    if (Array.isArray(db.orders)) {
      db.orders.forEach(function (o) {
        o.statusPembayaran = derivePaymentStatus(o);
      });
    }

    // 2. Pastikan setiap Supplier memiliki info Rekening Bank
    var defaultSupplierBanks = {
      'SUP-001': 'HSBC Hong Kong • 801-449201-838 (USD / IDR Escrow)',
      'SUP-002': 'Bank of China Shenzhen • 7559-2018-9921 (L/C Trade)',
      'SUP-003': 'Bank Mandiri KCP Sunter • 120-00-8839102-4',
      'SUP-004': 'BCA KCU Bekasi • 521-009-8812',
      'SUP-005': 'Bank Permata Tangerang • 412-889-0021'
    };
    if (Array.isArray(db.suppliers)) {
      db.suppliers.forEach(function (s) {
        if (!s.bankAccount) {
          s.bankAccount = defaultSupplierBanks[s.id] || 'BCA Corporate • 521-880-1192';
        }
      });
    }

    // 3. Pastikan setiap SKU memiliki spesifikasi angka & sub-kategori lengkap + sinkron db.products
    if (Array.isArray(db.inventory)) {
      db.inventory.forEach(function (item) {
        if (!item.webPublished) item.webPublished = 'Tayang di Katalog';
        if (item.category === 'Baterai RITAR' || item.category === 'Baterai BSB') item.category = 'Battery';
        if (item.category === 'UPS Ablerex') item.category = 'UPS';
        if (item.category === 'Inverter & Solar') {
          item.category = (item.sku || '').indexOf('SLR') !== -1 ? 'Solar Panel' : 'Inverter';
        }
        if (!item.subCategory) item.subCategory = '-';
        if (item.voltageVolt == null) item.voltageVolt = 12;
        if (item.capacityAh == null) item.capacityAh = 100;
        if (item.powerKva == null) item.powerKva = 1.2;
        if (item.dimLength == null) item.dimLength = 440;
        if (item.dimWidth == null) item.dimWidth = 220;
        if (item.dimHeight == null) item.dimHeight = 220;
        if (item.warrantyMonths == null) item.warrantyMonths = 12;
      });
      db.products = db.inventory.map(function (it) {
        return {
          sku: it.sku,
          name: it.name,
          category: it.category || 'Battery',
          subCategory: it.subCategory || '-',
          unit: it.unit || 'Unit',
          voltageVolt: Number(it.voltageVolt) || 0,
          capacityAh: Number(it.capacityAh) || 0,
          powerKva: Number(it.powerKva) || 0,
          dimLength: Number(it.dimLength) || 0,
          dimWidth: Number(it.dimWidth) || 0,
          dimHeight: Number(it.dimHeight) || 0,
          warrantyMonths: Number(it.warrantyMonths) || 12,
          price: Number(it.price != null ? it.price : it.sellPrice) || 0,
          sellPrice: Number(it.sellPrice != null ? it.sellPrice : it.price) || 0,
          cost: Number(it.cost != null ? it.cost : it.hpp) || 0,
          hpp: Number(it.hpp != null ? it.hpp : it.cost) || 0,
          minStock: Number(it.minStok != null ? it.minStok : it.minStock) || 0,
          rack: it.rack || it.location || 'RAK-A01',
          webPublished: it.webPublished
        };
      });
    }

    // 4. Pastikan struktur Garansi, Klaim, Pembelian Stok, OPX & Income tersedia
    if (!Array.isArray(db.stockPurchases)) db.stockPurchases = [];
    if (!Array.isArray(db.warranties)) db.warranties = [];
    if (!Array.isArray(db.warrantyClaims)) db.warrantyClaims = [];
    if (!Array.isArray(db.opxRecords)) db.opxRecords = [];
    if (!Array.isArray(db.manualIncomes)) db.manualIncomes = [];

    db.warranties.forEach(function (w) {
      w.status = computeWarrantyStatus(w);
      if (!Array.isArray(w.sealHistory)) {
        w.sealHistory = [{
          date: w.startDate,
          event: 'Penerbitan Surat Jalan ' + (w.refDeliveryId || '-'),
          customerName: w.customerName,
          yearCode: w.yearCode || '-',
          sealNumber: w.sealNumber || '-',
          note: 'Segel awal terpasang'
        }];
      }
    });

    // 4. Pastikan setiap Rak memiliki keterangan lengkap
    if (Array.isArray(db.racks)) {
      db.racks.forEach(function (r) {
        if (!r.description) {
          r.description = r.category + ' • Standar Suhu: ' + (r.tempSpec || '22°C Terkendali');
        }
      });
    }

    // 5. Pastikan setiap baris Stock Ledger memiliki Saldo Akhir Fisik (finalPhysical)
    if (Array.isArray(db.stockLedger)) {
      db.stockLedger.forEach(function (entry) {
        if (entry.finalPhysical == null) {
          var skuMatch = (db.inventory || []).find(function (i) { return i.sku === entry.sku; });
          entry.finalPhysical = skuMatch ? skuMatch.fisik : 25;
        }
      });
    }

    // 6. Normalisasi & Pengayaan Data Pengadaan Supplier (PO-YYYYMM-XXXX)
    if (Array.isArray(db.procurements)) {
      var hasPo0002 = db.procurements.some(function (p) { return p.id === 'PO-202610-0002'; });
      if (!hasPo0002) {
        db.procurements.push({
          id: 'PO-202610-0002',
          supplierId: 'SUP-001',
          supplierName: 'Ritar Power International Ltd',
          refOrderId: 'SO-202611-0010',
          orderDate: '2026-10-20',
          etaDate: '2026-11-01',
          statusApproval: 'Disetujui',
          statusReceiving: 'Diterima Sebagian',
          items: [
            { sku: 'SKU-RTR-12100', name: 'Baterai RITAR RA12-100 (12V 100Ah VRLA AGM)', qty: 50, unit: 'Unit', hpp: 2450000 }
          ],
          totalHpp: 122500000,
          notes: '40 unit telah diterima via GR-202611-0003 (38 lolos QC, 2 karantina). Sisa 10 unit menyusul.'
        });
      }

      var hasPo0006 = db.procurements.some(function (p) { return p.id === 'PO-202611-0006'; });
      if (!hasPo0006) {
        db.procurements.unshift({
          id: 'PO-202611-0006',
          supplierId: 'SUP-003',
          supplierName: 'Ablerex Electronics Co., Ltd',
          refOrderId: 'SO-202611-0011',
          orderDate: '2026-11-06',
          etaDate: '2026-11-16',
          statusApproval: 'Draft',
          statusReceiving: 'Menunggu',
          items: [
            { sku: 'SKU-ABL-ARS30K', name: 'UPS Ablerex Ares 30 kVA 3-Phase Online Transformerless', qty: 3, unit: 'Unit', hpp: 86000000 }
          ],
          totalHpp: 258000000,
          notes: 'Draft pengadaan stok proyek baja berat & buffer gudang.'
        });
      }

      db.procurements.forEach(function (po) {
        if (po.statusApproval === 'Menunggu Persetujuan') {
          po.statusApproval = 'Diajukan';
        }
        if (po.statusReceiving === 'Belum Diterima' || po.statusReceiving === 'Dalam Perjalanan') {
          po.statusReceiving = 'Menunggu';
        } else if (po.statusReceiving === 'Diterima Penuh (GR)') {
          po.statusReceiving = 'Diterima Penuh';
        }
        var dpp = Number(po.dpp || po.totalHpp) || 0;
        var ppn = po.ppn != null ? Number(po.ppn) : Math.round(dpp * 0.11);
        po.dpp = dpp;
        po.ppn = ppn;
        po.total = po.total != null ? Number(po.total) : (dpp + ppn);
      });
    }

    // 7. Normalisasi & Pengayaan Data Pengiriman (SJ-YYYYMM-XXXX)
    if (!Array.isArray(db.deliveries)) {
      db.deliveries = [];
    }
    var hasSj0009 = db.deliveries.some(function (d) { return d.id === 'SJ-202611-0009'; });
    if (!hasSj0009) {
      db.deliveries.unshift({
        id: 'SJ-202611-0009',
        orderId: 'SO-202611-0009',
        clientPoNumber: 'SAI/PROC/PO/2026/773',
        customerName: 'PT. Sumber Abadi Indonesia',
        deliveryDate: '2026-11-06',
        driverName: 'Pak Slamet Riyadi',
        vehiclePlate: 'B 9482 KXT (Blindvan Box NPP-02)',
        deliveryType: 'Pengiriman Penuh',
        status: 'Sedang Dikirim',
        bastFileName: null,
        address: 'Kawasan Industri Jababeka II Blok C-8, Cikarang, Bekasi',
        recipientPic: 'Ibu Ratna Kusuma',
        items: [
          { sku: 'SKU-AVR-30KVA', name: 'Servo Voltage Stabilizer 3-Phase 30 kVA Heavy Industrial', qty: 3, unit: 'Unit', serialRange: 'AVR30-2611-001 s/d 003' },
          { sku: 'SKU-RTR-12200', name: 'Baterai RITAR RA12-200 (12V 200Ah Deep Cycle)', qty: 8, unit: 'Unit', serialRange: 'RTR200-2611-041 s/d 048' }
        ]
      });
    }

    // 8. Normalisasi & Pengayaan Data Invoice (INV-YYYYMM-XXXX)
    if (!Array.isArray(db.invoices)) {
      db.invoices = [];
    }
    db.invoices.forEach(function (inv) {
      if (!inv.items || inv.items.length === 0) {
        var matchOrder = (db.orders || []).find(function (o) { return o.id === inv.orderId; });
        if (matchOrder && matchOrder.items) {
          inv.items = JSON.parse(JSON.stringify(matchOrder.items));
        }
      }
      if (!inv.customerName) {
        var matchO = (db.orders || []).find(function (o) { return o.id === inv.orderId; });
        if (matchO) {
          inv.customerName = matchO.customerName;
          inv.clientPoNumber = matchO.clientPoNumber;
        }
      }
      if (inv.paidAmount == null) {
        inv.paidAmount = inv.status === 'Lunas' ? inv.total : 0;
      }
    });
  }

  ensureDataSchema(window.NPP_ERP_DATA);

  /* ==========================================================================
     9. ORDERS CONTROLLER (KHUSUS HALAMAN internal/orders.html — TUGAS 2.1)
     ========================================================================== */
  var OrdersController = {
    table: null,
    lineItemCounter: 0,

    init: function () {
      if (!document.getElementById('erpOrdersPage')) return;

      var self = this;
      ensureDataSchema(window.NPP_ERP_DATA);
      this.renderOrdersKPIs();
      this.syncCreateButtonRBAC();
      this.initOrdersMainTable();
      this.bindCreateOrderModal();
      this.bindOrderDetailModal();

      RoleManager.onChange(function () {
        self.renderOrdersKPIs();
        self.syncCreateButtonRBAC();
        if (self.table) self.table.render();
      });
    },

    syncCreateButtonRBAC: function () {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var btnCreate = document.getElementById('btnOpenCreateOrderModal');
      var canCreateSO = roleCfg.code === 'Operasional' || roleCfg.code === 'Super Admin' || roleCfg.code === 'Sales / Operasional' || roleCfg.code === 'Administrator';

      if (btnCreate) {
        btnCreate.disabled = !canCreateSO;
        btnCreate.title = canCreateSO
          ? 'Buat PO Pelanggan B2B Baru'
          : 'Hanya peran Operasional atau Super Admin yang dapat menginput PO Pelanggan baru';
      }
    },

    renderOrdersKPIs: function () {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();

      var totalOrders = db.orders.length;
      var totalValue = db.orders.reduce(function (acc, o) { return acc + (o.total || 0); }, 0);
      var totalUnitsOrdered = db.orders.reduce(function (acc, o) {
        var sumQty = (o.items || []).reduce(function (s, i) { return s + (Number(i.qty) || 0); }, 0);
        return acc + sumQty;
      }, 0);

      var pendingApprovalCount = db.orders.filter(function (o) {
        return o.statusApproval === 'Menunggu Persetujuan';
      }).length;

      var reservedCount = db.orders.filter(function (o) {
        return o.statusPemenuhan === 'Stok Direservasi' || o.statusPemenuhan === 'Siap Kirim';
      }).length;
      var shortageCount = db.orders.filter(function (o) {
        return o.statusPemenuhan === 'Menunggu Pengadaan';
      }).length;

      var paidCount = db.orders.filter(function (o) {
        return o.statusPembayaran === 'Lunas';
      }).length;
      var overdueCount = db.orders.filter(function (o) {
        return o.statusPembayaran === 'Jatuh Tempo' || o.statusPenagihan === 'Jatuh Tempo';
      }).length;

      var elTotalLabel = document.getElementById('ordersKpiTotalLabel');
      var elTotalVal = document.getElementById('ordersKpiTotalVal');
      var elTotalSub = document.getElementById('ordersKpiTotalSub');

      if (!roleCfg.canViewPrice) {
        if (elTotalLabel) elTotalLabel.textContent = 'Total Volume Pesanan';
        if (elTotalVal) elTotalVal.textContent = totalUnitsOrdered + ' Unit / Cell';
        if (elTotalSub) elTotalSub.textContent = 'Dari ' + totalOrders + ' dokumen PO Pelanggan (Harga Terproteksi)';
      } else {
        if (elTotalLabel) elTotalLabel.textContent = 'Total Nilai PO Pelanggan';
        if (elTotalVal) elTotalVal.textContent = formatRupiah(totalValue);
        if (elTotalSub) elTotalSub.textContent = 'Akumulasi ' + totalOrders + ' PO Pelanggan B2B (+PPN 11%)';
      }

      var elAppVal = document.getElementById('ordersKpiApprovalVal');
      var elAppSub = document.getElementById('ordersKpiApprovalSub');
      if (elAppVal) elAppVal.textContent = pendingApprovalCount + ' PO Pending';
      if (elAppSub) elAppSub.textContent = 'Menunggu otorisasi Super Admin';

      var elFulVal = document.getElementById('ordersKpiFulfillmentVal');
      if (elFulVal) {
        var fulHtml = '<div class="erp-kpi-dual-row">' +
          '<span class="erp-kpi-dual-item"><strong class="erp-kpi-dual-num">' + reservedCount + '</strong><span class="erp-kpi-dual-label">Direservasi</span></span>';
        if (shortageCount > 0) {
          fulHtml += '<span class="erp-kpi-dual-item"><strong class="erp-kpi-dual-num text-warning">' + shortageCount + '</strong><span class="erp-kpi-dual-label">Backorder</span></span>';
        }
        fulHtml += '</div>';
        elFulVal.innerHTML = fulHtml;
      }

      var elPayVal = document.getElementById('ordersKpiPaymentVal');
      if (elPayVal) {
        var payHtml = '<div class="erp-kpi-dual-row">' +
          '<span class="erp-kpi-dual-item"><strong class="erp-kpi-dual-num">' + paidCount + '</strong><span class="erp-kpi-dual-label">Lunas</span></span>';
        if (overdueCount > 0) {
          payHtml += '<span class="erp-kpi-dual-item"><strong class="erp-kpi-dual-num text-danger">' + overdueCount + '</strong><span class="erp-kpi-dual-label">Overdue</span></span>';
        }
        payHtml += '</div>';
        elPayVal.innerHTML = payHtml;
      }
    },

    initOrdersMainTable: function () {
      var self = this;
      this.table = new TableEngine({
        tbodyId: 'ordersMainTbody',
        paginationId: 'ordersPaginationBar',
        searchInputId: 'ordersSearchInput',
        pageSizeSelectId: 'ordersPageSizeSelect',
        defaultPageSize: 5,
        colSpan: 9,
        getData: function () {
          return window.NPP_ERP_DATA.orders;
        },
        searchFn: function (order, q) {
          var skuMatch = (order.items || []).some(function (it) {
            return it.sku.toLowerCase().indexOf(q) !== -1 || it.name.toLowerCase().indexOf(q) !== -1;
          });
          return (
            order.id.toLowerCase().indexOf(q) !== -1 ||
            order.clientPoNumber.toLowerCase().indexOf(q) !== -1 ||
            order.customerName.toLowerCase().indexOf(q) !== -1 ||
            order.salesPic.toLowerCase().indexOf(q) !== -1 ||
            skuMatch
          );
        },
        filters: [
          {
            selectId: 'filterDimApproval',
            match: function (order, val) { return order.statusApproval === val; }
          },
          {
            selectId: 'filterDimFulfillment',
            match: function (order, val) { return order.statusPemenuhan === val; }
          },
          {
            selectId: 'filterDimDelivery',
            match: function (order, val) { return order.statusPengiriman === val; }
          },
          {
            selectId: 'filterDimBilling',
            match: function (order, val) { return order.statusPenagihan === val; }
          },
          {
            selectId: 'filterDimPayment',
            match: function (order, val) { return derivePaymentStatus(order) === val; }
          }
        ],
        renderRow: function (order) {
          var roleCfg = RoleManager.getCurrentRoleConfig();
          var paymentStat = derivePaymentStatus(order);
          var canApproveNow = roleCfg.canApprove && order.statusApproval === 'Menunggu Persetujuan';
          var totalQty = (order.items || []).reduce(function (s, i) { return s + (Number(i.qty) || 0); }, 0);

          var actionsHtml =
            '<div class="erp-action-btns">' +
            '<a href="orders-detail.html?id=' + encodeURIComponent(order.id) + '" class="btn-erp btn-erp-secondary btn-erp-sm">Detail PO</a>' +
            (canApproveNow
              ? '<button type="button" class="btn-erp btn-erp-success btn-erp-sm" data-approve-so-row="' + order.id + '">Setujui</button>' +
                '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-reject-so-row="' + order.id + '">Tolak</button>'
              : '') +
            '</div>';

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(order.id) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(order.customerName) + '</span></td>' +
            '<td class="col-financial"><span class="cell-money">' + formatMoneyRBAC(order.total, false) + '</span></td>' +
            '<td>' + renderStatusBadge(order.statusApproval) + '</td>' +
            '<td>' + renderStatusBadge(order.statusPemenuhan) + '</td>' +
            '<td>' + renderStatusBadge(order.statusPengiriman) + '</td>' +
            '<td class="col-financial">' + renderStatusBadge(order.statusPenagihan) + '</td>' +
            '<td class="col-financial">' + renderStatusBadge(paymentStat) + '</td>' +
            '<td>' + actionsHtml + '</td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('ordersMainTbody');
          if (!tbody) return;

          tbody.querySelectorAll('[data-open-so-detail]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.openOrderDetailModal(btn.getAttribute('data-open-so-detail'));
            });
          });

          tbody.querySelectorAll('[data-approve-so-row]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.updateOrderApproval(btn.getAttribute('data-approve-so-row'), 'Disetujui');
            });
          });

          tbody.querySelectorAll('[data-reject-so-row]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.updateOrderApproval(btn.getAttribute('data-reject-so-row'), 'Ditolak');
            });
          });
        }
      });

      this.table.render();
    },

    updateOrderApproval: function (soId, decision) {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      if (!roleCfg.canApprove) {
        showToast('Akses ditolak: Otorisasi PO hanya untuk peran Super Admin.');
        return;
      }

      var db = window.NPP_ERP_DATA;
      var order = db.orders.find(function (o) { return o.id === soId; });
      if (!order) return;

      var self = this;
      var isApprove = decision === 'Disetujui';
      showConfirmAlert({
        type: isApprove ? 'success' : 'danger',
        title: isApprove ? 'Setujui PO ' + order.id : 'Tolak PO ' + order.id,
        message: isApprove
          ? 'Otorisasi pesanan ' + order.customerName + ' senilai ' + formatMoneyRBAC(order.total, false) + '? Status pesanan akan dilanjutkan ke pemrosesan gudang.'
          : 'Tolak pengajuan pesanan ' + order.customerName + '? Status pesanan akan ditangguhkan.',
        confirmText: isApprove ? 'Setujui PO' : 'Tolak PO',
        confirmClass: isApprove ? 'btn-erp-success' : 'btn-erp-danger',
        onConfirm: function () {
          order.statusApproval = decision;
          if (decision === 'Disetujui') {
            order.statusOrder = 'Diproses';
            if (order.statusPemenuhan === 'Stok Direservasi') {
              order.statusPengiriman = 'Siap Kirim Gudang';
            }
          } else if (decision === 'Ditolak') {
            order.statusOrder = 'Ditangguhkan';
          }

          saveDatabase(db);
          addAuditLog(
            decision === 'Disetujui' ? 'APPROVE_SO' : 'REJECT_SO',
            order.id,
            'Mengubah status persetujuan ' + order.id + ' (' + order.customerName + ') menjadi: ' + decision
          );

          RoleManager.updateSidebarCounters();
          self.renderOrdersKPIs();
          if (self.table) self.table.render();
          showToast('Status persetujuan ' + order.id + ' diperbarui menjadi: ' + decision, isApprove ? 'success' : 'info');
        }
      });
    },

    bindCreateOrderModal: function () {
      var self = this;
      var modal = document.getElementById('createOrderModal');
      var openBtn = document.getElementById('btnOpenCreateOrderModal');
      var closeBtn = document.getElementById('closeCreateOrderModal');
      var cancelBtn = document.getElementById('cancelCreateOrderBtn');
      var customerSelect = document.getElementById('soCustomerSelect');
      var topSelect = document.getElementById('soPaymentTerm');
      var clientPoInput = document.getElementById('soClientPoNumber');
      var fileInput = document.getElementById('soPoFileInput');
      var fileLabel = document.getElementById('soPoFileLabel');
      var addRowBtn = document.getElementById('btnAddSoLineItem');
      var form = document.getElementById('createOrderForm');

      if (!modal) return;

      var closeModal = function () {
        modal.classList.remove('modal-open');
      };

      if (openBtn) {
        openBtn.addEventListener('click', function () {
          var roleCfg = RoleManager.getCurrentRoleConfig();
          if (roleCfg.code !== 'Operasional' && roleCfg.code !== 'Super Admin' && roleCfg.code !== 'Sales / Operasional' && roleCfg.code !== 'Administrator') {
            showToast('Hanya peran Operasional atau Super Admin yang diizinkan menginput PO Pelanggan baru.');
            return;
          }
          self.prepareCreateOrderForm();
          modal.classList.add('modal-open');
        });
      }

      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
      });

      if (customerSelect) {
        customerSelect.addEventListener('change', function () {
          var custId = customerSelect.value;
          var cust = window.NPP_ERP_DATA.customers.find(function (c) { return c.id === custId; });
          if (cust && topSelect) {
            topSelect.value = cust.paymentTerm || 'NET 30';
          }
          var custHint = document.getElementById('soCustomerInfoHint');
          if (custHint && cust) {
            custHint.textContent = 'NPWP: ' + cust.npwp + ' • PIC: ' + cust.pic + ' • Alamat Kirim: ' + cust.address;
          }
        });
      }

      if (fileInput && fileLabel) {
        fileInput.addEventListener('change', function () {
          if (fileInput.files && fileInput.files.length > 0) {
            fileLabel.textContent = 'Berkas dipilih: ' + fileInput.files[0].name;
          }
        });
      }

      if (clientPoInput && fileLabel) {
        clientPoInput.addEventListener('input', function () {
          if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
            var cleanNo = clientPoInput.value.trim().replace(/[^a-zA-Z0-9-_]/g, '-') || 'Baru';
            fileLabel.textContent = 'Simulasi Arsip PDF: PO-Klien-' + cleanNo + '.pdf';
          }
        });
      }

      if (addRowBtn) {
        addRowBtn.addEventListener('click', function () {
          self.addLineItemRow();
        });
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          self.submitCreateOrderForm();
        });
      }
    },

    prepareCreateOrderForm: function () {
      var db = window.NPP_ERP_DATA;
      var customerSelect = document.getElementById('soCustomerSelect');
      if (customerSelect) {
        customerSelect.innerHTML = db.customers.map(function (c) {
          return '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.name) + ' (' + escapeHtml(c.paymentTerm) + ')</option>';
        }).join('');
      }

      var firstCust = db.customers[0];
      var topSelect = document.getElementById('soPaymentTerm');
      if (firstCust && topSelect) {
        topSelect.value = firstCust.paymentTerm || 'NET 30';
      }
      var custHint = document.getElementById('soCustomerInfoHint');
      if (custHint && firstCust) {
        custHint.textContent = 'NPWP: ' + firstCust.npwp + ' • PIC: ' + firstCust.pic + ' • Alamat Kirim: ' + firstCust.address;
      }

      var clientPoInput = document.getElementById('soClientPoNumber');
      if (clientPoInput) clientPoInput.value = '';

      var targetInput = document.getElementById('soDeliveryTarget');
      if (targetInput) targetInput.value = '2026-11-20';

      var notesInput = document.getElementById('soProjectNotes');
      if (notesInput) notesInput.value = '';

      var fileInput = document.getElementById('soPoFileInput');
      if (fileInput) fileInput.value = '';
      var fileLabel = document.getElementById('soPoFileLabel');
      if (fileLabel) fileLabel.textContent = 'Simulasi Arsip PDF: PO-Klien-Signed.pdf';

      var container = document.getElementById('soLineItemsContainer');
      if (container) {
        container.innerHTML = '';
        this.lineItemCounter = 0;
        this.addLineItemRow();
      }
    },

    addLineItemRow: function () {
      var self = this;
      var container = document.getElementById('soLineItemsContainer');
      if (!container) return;

      var db = window.NPP_ERP_DATA;
      this.lineItemCounter += 1;
      var rowId = 'soLineRow_' + this.lineItemCounter;
      var defaultSku = db.inventory[0];

      var skuOptionsHtml = db.inventory.map(function (item) {
        return (
          '<option value="' + escapeHtml(item.sku) + '">' +
          escapeHtml(item.sku) + ' — ' + escapeHtml(item.name) + ' (Tersedia: ' + item.tersedia + ' ' + escapeHtml(item.unit) + ')' +
          '</option>'
        );
      }).join('');

      var rowEl = document.createElement('div');
      rowEl.className = 'erp-line-item-row';
      rowEl.id = rowId;
      rowEl.innerHTML =
        '<div class="erp-line-item-col">' +
        '<span class="erp-line-item-sublabel">Produk / SKU Industri</span>' +
        '<select class="erp-select so-row-sku" aria-label="Pilih SKU">' + skuOptionsHtml + '</select>' +
        '<span class="erp-line-item-stock-hint so-row-stock-hint"></span>' +
        '</div>' +
        '<div class="erp-line-item-col">' +
        '<span class="erp-line-item-sublabel">Kuantitas</span>' +
        '<input type="number" class="erp-input so-row-qty" min="1" value="2" required />' +
        '</div>' +
        '<div class="erp-line-item-col">' +
        '<span class="erp-line-item-sublabel">Harga Satuan (Rp)</span>' +
        '<input type="number" class="erp-input so-row-price" min="0" step="1000" value="' + (defaultSku ? defaultSku.sellPrice : 0) + '" required />' +
        '</div>' +
        '<div class="erp-line-item-col">' +
        '<span class="erp-line-item-sublabel">Subtotal Baris</span>' +
        '<div class="erp-line-item-subtotal so-row-subtotal">Rp 0</div>' +
        '</div>' +
        '<div class="erp-line-item-col">' +
        '<span class="erp-line-item-sublabel">Hapus</span>' +
        '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm so-row-remove" aria-label="Hapus Baris">Hapus</button>' +
        '</div>';

      container.appendChild(rowEl);

      var skuSel = rowEl.querySelector('.so-row-sku');
      var qtyInp = rowEl.querySelector('.so-row-qty');
      var priceInp = rowEl.querySelector('.so-row-price');
      var removeBtn = rowEl.querySelector('.so-row-remove');

      skuSel.addEventListener('change', function () {
        var found = db.inventory.find(function (i) { return i.sku === skuSel.value; });
        if (found) {
          priceInp.value = found.sellPrice;
        }
        self.recalculateOrderFormTotals();
      });

      qtyInp.addEventListener('input', function () {
        self.recalculateOrderFormTotals();
      });

      priceInp.addEventListener('input', function () {
        self.recalculateOrderFormTotals();
      });

      removeBtn.addEventListener('click', function () {
        var allRows = container.querySelectorAll('.erp-line-item-row');
        if (allRows.length <= 1) {
          showToast('Minimal harus terdapat 1 baris barang dalam PO Pelanggan.');
          return;
        }
        showConfirmAlert({
          type: 'warning',
          title: 'Hapus Baris Barang',
          message: 'Apakah Anda yakin ingin menghapus baris barang ini dari formulir PO?',
          confirmText: 'Hapus Baris',
          confirmClass: 'btn-erp-danger',
          onConfirm: function () {
            rowEl.remove();
            self.recalculateOrderFormTotals();
            showToast('Baris barang telah dihapus.');
          }
        });
      });

      this.recalculateOrderFormTotals();
    },

    recalculateOrderFormTotals: function () {
      var container = document.getElementById('soLineItemsContainer');
      if (!container) return;

      var db = window.NPP_ERP_DATA;
      var dpp = 0;
      var rows = container.querySelectorAll('.erp-line-item-row');

      rows.forEach(function (row) {
        var skuVal = row.querySelector('.so-row-sku').value;
        var qty = Math.max(1, parseInt(row.querySelector('.so-row-qty').value, 10) || 0);
        var price = Math.max(0, parseFloat(row.querySelector('.so-row-price').value) || 0);
        var sub = qty * price;
        dpp += sub;

        var subEl = row.querySelector('.so-row-subtotal');
        if (subEl) subEl.textContent = formatRupiah(sub);

        var hintEl = row.querySelector('.so-row-stock-hint');
        var skuObj = db.inventory.find(function (i) { return i.sku === skuVal; });
        if (hintEl && skuObj) {
          if (qty <= skuObj.tersedia) {
            hintEl.className = 'erp-line-item-stock-hint so-row-stock-hint';
            hintEl.textContent = 'Stok Tersedia (ATP): ' + skuObj.tersedia + ' ' + skuObj.unit + ' — Siap Direservasi Otomatis';
          } else {
            var kurang = qty - skuObj.tersedia;
            hintEl.className = 'erp-line-item-stock-hint erp-line-item-stock-warn so-row-stock-hint';
            hintEl.textContent = 'Stok Tersedia: ' + skuObj.tersedia + ' ' + skuObj.unit + ' (Kurang ' + kurang + ' ' + skuObj.unit + ' -> Masuk Antrean Pengadaan)';
          }
        }
      });

      var ppn = Math.round(dpp * 0.11);
      var grand = dpp + ppn;

      var elDpp = document.getElementById('soCalcDpp');
      var elPpn = document.getElementById('soCalcPpn');
      var elGrand = document.getElementById('soCalcGrandTotal');

      if (elDpp) elDpp.textContent = formatRupiah(dpp);
      if (elPpn) elPpn.textContent = formatRupiah(ppn);
      if (elGrand) elGrand.textContent = formatRupiah(grand);
    },

    submitCreateOrderForm: function () {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();

      var custId = document.getElementById('soCustomerSelect').value;
      var cust = db.customers.find(function (c) { return c.id === custId; }) || db.customers[0];
      var clientPoNo = document.getElementById('soClientPoNumber').value.trim();
      var deliveryTarget = document.getElementById('soDeliveryTarget').value || '2026-11-20';
      var paymentTerm = document.getElementById('soPaymentTerm').value || 'NET 30';
      var notes = document.getElementById('soProjectNotes').value.trim();
      var fileInput = document.getElementById('soPoFileInput');

      if (!clientPoNo) {
        showToast('Mohon isi Nomor PO Eksternal dari Pelanggan.');
        return;
      }

      var container = document.getElementById('soLineItemsContainer');
      var rows = container ? container.querySelectorAll('.erp-line-item-row') : [];
      if (!rows || rows.length === 0) return;

      var lineItems = [];
      var dpp = 0;
      var hasShortage = false;

      var nextNum = db.orders.length + 1;
      var pad4 = function (n) {
        var s = String(n);
        while (s.length < 4) s = '0' + s;
        return s;
      };
      var newSoId = 'SO-202611-' + pad4(nextNum);

      rows.forEach(function (row) {
        var skuCode = row.querySelector('.so-row-sku').value;
        var qty = Math.max(1, parseInt(row.querySelector('.so-row-qty').value, 10) || 1);
        var price = Math.max(0, parseFloat(row.querySelector('.so-row-price').value) || 0);
        var skuObj = db.inventory.find(function (i) { return i.sku === skuCode; });

        if (skuObj) {
          lineItems.push({
            sku: skuObj.sku,
            name: skuObj.name,
            qty: qty,
            unit: skuObj.unit,
            price: price
          });
          dpp += qty * price;

          // Cek & Kunci Reservasi Stok Otomatis
          if (skuObj.tersedia >= qty) {
            skuObj.reservasi += qty;
            skuObj.tersedia = skuObj.layak - skuObj.reservasi;
          } else {
            hasShortage = true;
            var lockQty = Math.max(0, skuObj.tersedia);
            if (lockQty > 0) {
              skuObj.reservasi += lockQty;
              skuObj.tersedia = skuObj.layak - skuObj.reservasi;
            }
          }

          db.stockLedger.unshift({
            id: 'MUT-' + (100 + db.stockLedger.length + 1),
            date: '2026-11-06 15:00',
            sku: skuObj.sku,
            skuName: skuObj.name,
            type: 'RESERVASI',
            qty: qty,
            refDoc: newSoId,
            pic: roleCfg.userName,
            note: 'Reservasi otomatis PO baru ' + cust.name + ' (' + clientPoNo + ')'
          });
        }
      });

      var ppn = Math.round(dpp * 0.11);
      var total = dpp + ppn;

      var poFileName = 'PO-' + clientPoNo.replace(/[^a-zA-Z0-9-_]/g, '-') + '.pdf';
      if (fileInput && fileInput.files && fileInput.files.length > 0) {
        poFileName = fileInput.files[0].name;
      }

      var newOrder = {
        id: newSoId,
        clientPoNumber: clientPoNo,
        customerId: cust.id,
        customerName: cust.name,
        orderDate: '2026-11-06',
        deliveryTarget: deliveryTarget,
        paymentTerm: paymentTerm,
        poFileName: poFileName,
        salesPic: roleCfg.userName,
        items: lineItems,
        dpp: dpp,
        ppn: ppn,
        total: total,
        statusOrder: 'Dikonfirmasi',
        statusApproval: 'Menunggu Persetujuan',
        statusPemenuhan: hasShortage ? 'Menunggu Pengadaan' : 'Stok Direservasi',
        statusPengiriman: 'Belum Dikirim',
        statusPenagihan: 'Belum Ditagih',
        statusPembayaran: 'Belum Dibayar',
        notes: notes || ('Pesanan B2B ' + cust.name + ' (' + clientPoNo + ').')
      };

      db.orders.unshift(newOrder);

      // Tambahkan berkas PO ke repositori Arsip Digital
      db.archives.unshift({
        id: 'ARC-2026-' + pad4(db.archives.length + 1),
        docType: 'PO Asli Pelanggan',
        docNumber: clientPoNo,
        refId: newSoId,
        partner: cust.name,
        date: '2026-11-06',
        fileName: poFileName,
        uploadedBy: roleCfg.userName
      });

      saveDatabase(db);
      addAuditLog(
        'INPUT_PO_PELANGGAN',
        newSoId,
        'Mencatat PO baru ' + cust.name + ' (' + clientPoNo + ') senilai ' + formatRupiah(total) +
          ' | Status Pemenuhan: ' + newOrder.statusPemenuhan
      );

      RoleManager.updateSidebarCounters();
      this.renderOrdersKPIs();
      if (this.table) {
        this.table.currentPage = 1;
        this.table.render();
      }

      var modal = document.getElementById('createOrderModal');
      if (modal) modal.classList.remove('modal-open');

      showToast(
        'PO ' + newSoId + ' berhasil disimpan! Status Pemenuhan: ' + newOrder.statusPemenuhan
      );
    },

    bindOrderDetailModal: function () {
      var modal = document.getElementById('orderDetailModal');
      var closeBtn = document.getElementById('closeOrderDetailModal');
      var closeFooterBtn = document.getElementById('closeOrderDetailFooterBtn');

      var closeModal = function () {
        if (modal) modal.classList.remove('modal-open');
      };

      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      if (closeFooterBtn) closeFooterBtn.addEventListener('click', closeModal);
      if (modal) {
        modal.addEventListener('click', function (e) {
          if (e.target === modal) closeModal();
        });
      }
    },

    openOrderDetailModal: function (soId) {
      var modal = document.getElementById('orderDetailModal');
      if (!modal) {
        window.location.href = 'orders-detail.html?id=' + encodeURIComponent(soId);
        return;
      }
      var body = document.getElementById('orderDetailModalBody');
      var title = document.getElementById('orderDetailModalTitle');
      var approveBtn = document.getElementById('modalApproveOrderBtn');
      var rejectBtn = document.getElementById('modalRejectOrderBtn');
      if (!modal || !body) return;

      var db = window.NPP_ERP_DATA;
      var order = db.orders.find(function (o) { return o.id === soId; });
      if (!order) return;

      var roleCfg = RoleManager.getCurrentRoleConfig();
      var paymentStat = derivePaymentStatus(order);
      if (title) title.textContent = 'Detail PO Pelanggan — ' + order.id + ' • ' + order.clientPoNumber;

      var rowsHtml = order.items.map(function (item, idx) {
        var subtotal = item.qty * item.price;
        var skuInfo = db.inventory.find(function (s) { return s.sku === item.sku; });
        var stockTag = skuInfo
          ? 'Tersedia: ' + skuInfo.tersedia + ' ' + skuInfo.unit + ' | Reservasi: ' + skuInfo.reservasi + ' ' + skuInfo.unit
          : '-';
        return (
          '<tr>' +
          '<td>' + (idx + 1) + '</td>' +
          '<td><span class="cell-code">' + escapeHtml(item.sku) + '</span><span class="cell-subtext">' + escapeHtml(stockTag) + '</span></td>' +
          '<td><strong>' + escapeHtml(item.name) + '</strong></td>' +
          '<td><strong>' + item.qty + '</strong> ' + escapeHtml(item.unit) + '</td>' +
          '<td class="col-financial">' + formatMoneyRBAC(item.price, false) + '</td>' +
          '<td class="col-financial"><strong>' + formatMoneyRBAC(subtotal, false) + '</strong></td>' +
          '</tr>'
        );
      }).join('');

      body.innerHTML =
        '<div class="erp-form-grid modal-grid-spaced">' +
        '<div class="erp-kpi-card">' +
        '<span class="erp-kpi-label">Informasi Pelanggan & Dokumen PO</span>' +
        '<div class="modal-card-title-strong">' + escapeHtml(order.customerName) + '</div>' +
        '<span class="cell-subtext">No. PO Eksternal: ' + escapeHtml(order.clientPoNumber) + '</span>' +
        '<span class="cell-subtext">Berkas PDF PO Asli: ' + escapeHtml(order.poFileName) + '</span>' +
        '</div>' +
        '<div class="erp-kpi-card">' +
        '<span class="erp-kpi-label">Jadwal Pengiriman & Syarat Pembayaran</span>' +
        '<div class="modal-card-title-strong">Target Kirim: ' + escapeHtml(order.deliveryTarget) + '</div>' +
        '<span class="cell-subtext">Tgl Input SO: ' + escapeHtml(order.orderDate) + ' • TOP: ' + escapeHtml(order.paymentTerm) + '</span>' +
        '<span class="cell-subtext">Sales PIC: ' + escapeHtml(order.salesPic) + '</span>' +
        '</div>' +
        '</div>' +
        '<div class="stock-formula-strip modal-five-dim-strip">' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Persetujuan</div>' + renderStatusBadge(order.statusApproval) + '</div>' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Pemenuhan Stok</div>' + renderStatusBadge(order.statusPemenuhan) + '</div>' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Pengiriman</div>' + renderStatusBadge(order.statusPengiriman) + '</div>' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Penagihan</div>' + renderStatusBadge(order.statusPenagihan) + '</div>' +
        '<div class="stock-formula-box"><div class="stock-formula-title">Pembayaran</div>' + renderStatusBadge(paymentStat) + '</div>' +
        '</div>' +
        '<div class="erp-table-wrap modal-table-spaced">' +
        '<table class="erp-table">' +
        '<thead><tr><th>No</th><th>Kode SKU & Info Stok</th><th>Spesifikasi Unit Industri</th><th>Qty Pesanan</th><th class="col-financial">Harga Satuan</th><th class="col-financial">Subtotal</th></tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
        '</div>' +
        '<div class="erp-form-grid">' +
        '<div class="erp-kpi-card">' +
        '<span class="erp-kpi-label">Catatan Teknis & Instruksi Proyek</span>' +
        '<p class="modal-notes-text">' + escapeHtml(order.notes || '-') + '</p>' +
        '</div>' +
        '<div class="erp-kpi-card col-financial">' +
        '<span class="erp-kpi-label">Kalkulasi Nilai Transaksi B2B</span>' +
        '<div class="modal-summary-row"><span>DPP:</span><strong>' + formatMoneyRBAC(order.dpp, false) + '</strong></div>' +
        '<div class="modal-summary-row"><span>PPN 11%:</span><strong>' + formatMoneyRBAC(order.ppn, false) + '</strong></div>' +
        '<div class="modal-summary-total"><span>Grand Total PO:</span><strong>' + formatMoneyRBAC(order.total, false) + '</strong></div>' +
        '</div>' +
        '</div>';

      var self = this;
      var canDecide = roleCfg.canApprove && order.statusApproval === 'Menunggu Persetujuan';

      if (approveBtn) {
        approveBtn.classList.toggle('erp-hidden', !canDecide);
        approveBtn.onclick = function () {
          self.updateOrderApproval(order.id, 'Disetujui');
          modal.classList.remove('modal-open');
        };
      }
      if (rejectBtn) {
        rejectBtn.classList.toggle('erp-hidden', !canDecide);
        rejectBtn.onclick = function () {
          self.updateOrderApproval(order.id, 'Ditolak');
          modal.classList.remove('modal-open');
        };
      }

      modal.classList.add('modal-open');
    }
  };

  /* ==========================================================================
     10. MASTER DATA CONTROLLER (KHUSUS HALAMAN internal/master-data.html — TUGAS 2.2)
     ========================================================================== */
  var MasterDataController = {
    activeTab: 'customers',
    customersTable: null,
    suppliersTable: null,
    productsTable: null,
    categoriesTable: null,
    racksTable: null,

    init: function () {
      if (!document.getElementById('erpMasterDataPage')) return;

      var self = this;
      ensureDataSchema(window.NPP_ERP_DATA);
      this.populateProductCategoryFilter();
      this.updateTabCounts();
      this.bindTabSwitching();
      this.initCustomersTable();
      this.initSuppliersTable();
      this.initProductsTable();
      this.initCategoriesTable();
      this.initRacksTable();
      this.bindMasterModals();
      this.bindStockPurchaseModal();
      this.bindCategoryModal();

      // Dukung deep link hash #products atau #categories
      if (window.location.hash === '#products') {
        var prodTabBtn = document.querySelector('[data-master-tab="products"]');
        if (prodTabBtn) prodTabBtn.click();
      } else if (window.location.hash === '#categories') {
        var catTabBtn = document.querySelector('[data-master-tab="categories"]');
        if (catTabBtn) catTabBtn.click();
      }

      RoleManager.onChange(function () {
        if (self.customersTable) self.customersTable.render();
        if (self.suppliersTable) self.suppliersTable.render();
        if (self.productsTable) self.productsTable.render();
        if (self.categoriesTable) self.categoriesTable.render();
        if (self.racksTable) self.racksTable.render();
      });
    },

    populateProductCategoryFilter: function () {
      var sel = document.getElementById('filterMasterProdCategory');
      if (!sel) return;
      var db = window.NPP_ERP_DATA;
      var currentVal = sel.value || 'ALL';
      sel.innerHTML = '<option value="ALL">Semua Kategori</option>' +
        (db.categories || []).map(function (cat) {
          return '<option value="' + escapeHtml(cat.name) + '">' + escapeHtml(cat.name) + '</option>';
        }).join('');
      if (currentVal && Array.prototype.some.call(sel.options, function (o) { return o.value === currentVal; })) {
        sel.value = currentVal;
      }
    },

    updateTabCounts: function () {
      var db = window.NPP_ERP_DATA;
      var elC = document.getElementById('countTabCustomers');
      var elS = document.getElementById('countTabSuppliers');
      var elP = document.getElementById('countTabProducts');
      var elCat = document.getElementById('countTabCategories');
      var elR = document.getElementById('countTabRacks');

      if (elC) elC.textContent = (db.customers || []).length;
      if (elS) elS.textContent = (db.suppliers || []).length;
      if (elP) elP.textContent = (db.inventory || []).length;
      if (elCat) elCat.textContent = (db.categories || []).length;
      if (elR) elR.textContent = (db.racks || []).length;
    },

    bindTabSwitching: function () {
      var self = this;
      var tabBtns = document.querySelectorAll('[data-master-tab]');
      var tabPanes = document.querySelectorAll('[data-master-pane]');

      tabBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = btn.getAttribute('data-master-tab');
          self.activeTab = target;

          tabBtns.forEach(function (b) {
            b.classList.toggle('erp-tab-btn-active', b.getAttribute('data-master-tab') === target);
          });

          tabPanes.forEach(function (pane) {
            pane.classList.toggle('tab-pane-active', pane.getAttribute('data-master-pane') === target);
          });
        });
      });
    },

    initCustomersTable: function () {
      this.customersTable = new TableEngine({
        tbodyId: 'masterCustomersTbody',
        paginationId: 'masterCustomersPagination',
        searchInputId: 'masterCustomersSearch',
        pageSizeSelectId: 'masterCustomersPageSize',
        defaultPageSize: 5,
        colSpan: 7,
        getData: function () {
          return window.NPP_ERP_DATA.customers;
        },
        searchFn: function (c, q) {
          return (
            c.id.toLowerCase().indexOf(q) !== -1 ||
            c.name.toLowerCase().indexOf(q) !== -1 ||
            c.pic.toLowerCase().indexOf(q) !== -1 ||
            c.npwp.toLowerCase().indexOf(q) !== -1 ||
            c.address.toLowerCase().indexOf(q) !== -1
          );
        },
        filters: [
          {
            selectId: 'filterCustomerTop',
            match: function (c, val) { return c.paymentTerm === val; }
          }
        ],
        renderRow: function (c) {
          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(c.id) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(c.name) + '</span></td>' +
            '<td><strong>' + escapeHtml(c.pic) + '</strong></td>' +
            '<td><span>' + escapeHtml(c.phone) + '</span></td>' +
            '<td>' + escapeHtml(c.address) + '</td>' +
            '<td><span class="cell-code">' + escapeHtml(c.npwp) + '</span></td>' +
            '<td><span class="badge-status badge-info">' + escapeHtml(c.paymentTerm) + '</span></td>' +
            '</tr>'
          );
        }
      });
      this.customersTable.render();
    },

    initSuppliersTable: function () {
      this.suppliersTable = new TableEngine({
        tbodyId: 'masterSuppliersTbody',
        paginationId: 'masterSuppliersPagination',
        searchInputId: 'masterSuppliersSearch',
        pageSizeSelectId: 'masterSuppliersPageSize',
        defaultPageSize: 5,
        colSpan: 6,
        getData: function () {
          return window.NPP_ERP_DATA.suppliers;
        },
        searchFn: function (s, q) {
          return (
            s.id.toLowerCase().indexOf(q) !== -1 ||
            s.name.toLowerCase().indexOf(q) !== -1 ||
            s.origin.toLowerCase().indexOf(q) !== -1 ||
            s.pic.toLowerCase().indexOf(q) !== -1 ||
            (s.bankAccount || '').toLowerCase().indexOf(q) !== -1
          );
        },
        renderRow: function (s) {
          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(s.id) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(s.name) + '</span></td>' +
            '<td>' + escapeHtml(s.origin) + '</td>' +
            '<td><strong>' + escapeHtml(s.pic) + '</strong></td>' +
            '<td><span class="cell-code">' + escapeHtml(s.bankAccount || '-') + '</span></td>' +
            '<td><span class="badge-status badge-warning">' + s.leadTimeDays + ' Hari Kalender</span></td>' +
            '</tr>'
          );
        }
      });
      this.suppliersTable.render();
    },

    initProductsTable: function () {
      var self = this;
      this.productsTable = new TableEngine({
        tbodyId: 'masterProductsTbody',
        paginationId: 'masterProductsPagination',
        searchInputId: 'masterProductsSearch',
        pageSizeSelectId: 'masterProductsPageSize',
        defaultPageSize: 5,
        colSpan: 8,
        getData: function () {
          return window.NPP_ERP_DATA.inventory;
        },
        searchFn: function (p, q) {
          return (
            (p.sku || '').toLowerCase().indexOf(q) !== -1 ||
            (p.name || '').toLowerCase().indexOf(q) !== -1 ||
            (p.category || '').toLowerCase().indexOf(q) !== -1 ||
            (p.subCategory || '').toLowerCase().indexOf(q) !== -1 ||
            (p.rack || '').toLowerCase().indexOf(q) !== -1
          );
        },
        filters: [
          {
            selectId: 'filterMasterProdCategory',
            match: function (p, val) { return p.category === val; }
          }
        ],
        renderRow: function (p) {
          var pubStat = p.webPublished || 'Tayang di Katalog';
          var dimStr = (p.dimLength || 0) + ' × ' + (p.dimWidth || 0) + ' × ' + (p.dimHeight || 0) + ' mm';
          var specStr = (p.voltageVolt || 0) + 'V • ' + (p.capacityAh || 0) + 'Ah • ' + (p.powerKva || 0) + ' KVA';
          var stokBadge = (p.tersedia || 0) <= (p.minStok || 0) ? 'badge-warning' : 'badge-success';

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(p.sku) + '</span><span class="cell-subtext">' + escapeHtml(p.rack || 'RAK-A01') + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(p.name) + '</span><span class="cell-subtext">Dimensi: ' + escapeHtml(dimStr) + '</span></td>' +
            '<td><strong>' + escapeHtml(p.category) + '</strong><span class="cell-subtext">' + escapeHtml(p.subCategory || '-') + '</span></td>' +
            '<td><span class="cell-code">' + escapeHtml(specStr) + '</span></td>' +
            '<td><span class="badge-status ' + stokBadge + '">' + (p.tersedia || 0) + ' / ' + (p.fisik || 0) + ' ' + escapeHtml(p.unit) + '</span><span class="cell-subtext">Min: ' + (p.minStok || 0) + '</span></td>' +
            '<td class="col-financial"><span class="cell-money">' + formatMoneyRBAC(p.sellPrice, false) + '</span><span class="cell-subtext">Beli: ' + formatMoneyRBAC(p.hpp, true) + '</span></td>' +
            '<td><span class="badge-status badge-info">Garansi ' + (p.warrantyMonths || 12) + ' Bln</span><span class="cell-subtext">' + escapeHtml(pubStat) + '</span></td>' +
            '<td><div class="erp-action-btns"><button type="button" class="btn-erp btn-erp-primary btn-erp-sm" data-add-stock-sku="' + escapeHtml(p.sku) + '">+ Tambah Stok</button></div></td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('masterProductsTbody');
          if (!tbody) return;
          tbody.querySelectorAll('[data-add-stock-sku]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.openStockPurchaseModal(btn.getAttribute('data-add-stock-sku'));
            });
          });
        }
      });
      this.productsTable.render();
    },

    initCategoriesTable: function () {
      var self = this;
      if (!document.getElementById('masterCategoriesTbody')) return;
      this.categoriesTable = new TableEngine({
        tbodyId: 'masterCategoriesTbody',
        paginationId: 'masterCategoriesPagination',
        searchInputId: 'masterCategoriesSearch',
        pageSizeSelectId: 'masterCategoriesPageSize',
        defaultPageSize: 10,
        colSpan: 5,
        getData: function () {
          return window.NPP_ERP_DATA.categories || [];
        },
        searchFn: function (cat, q) {
          var subs = (cat.subCategories || []).join(' ').toLowerCase();
          return (
            (cat.id || '').toLowerCase().indexOf(q) !== -1 ||
            (cat.name || '').toLowerCase().indexOf(q) !== -1 ||
            subs.indexOf(q) !== -1
          );
        },
        renderRow: function (cat) {
          var db = window.NPP_ERP_DATA;
          var skuCount = (db.inventory || []).filter(function (i) { return i.category === cat.name; }).length;
          var chipsHtml = (cat.subCategories || []).map(function (sub) {
            return '<span class="erp-subcat-chip">' + escapeHtml(sub) + '</span>';
          }).join('');

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(cat.id) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(cat.name) + '</span></td>' +
            '<td><div class="erp-subcat-list">' + (chipsHtml || '<span class="cell-subtext">-</span>') + '</div></td>' +
            '<td><strong>' + skuCount + ' SKU</strong></td>' +
            '<td><div class="erp-action-btns">' +
              '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-edit-cat="' + escapeHtml(cat.id) + '">Edit</button>' +
              '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-del-cat="' + escapeHtml(cat.id) + '">Hapus</button>' +
            '</div></td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('masterCategoriesTbody');
          if (!tbody) return;
          tbody.querySelectorAll('[data-edit-cat]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.openCategoryModal(btn.getAttribute('data-edit-cat'));
            });
          });
          tbody.querySelectorAll('[data-del-cat]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.deleteCategory(btn.getAttribute('data-del-cat'));
            });
          });
        }
      });
      this.categoriesTable.render();
    },

    bindStockPurchaseModal: function () {
      var self = this;
      var openBtn = document.getElementById('btnOpenStockPurchaseModal');
      var modal = document.getElementById('modalAddStockPurchase');
      var closeBtn = document.getElementById('btnCloseStockPurchaseModal');
      var cancelBtn = document.getElementById('btnCancelStockPurchaseModal');
      var form = document.getElementById('formStockPurchase');
      var skuSel = document.getElementById('stkPurchaseSku');
      var costInp = document.getElementById('stkPurchaseCost');
      if (!modal) return;

      var closeModal = function () { modal.classList.remove('modal-open'); };
      if (openBtn) {
        openBtn.addEventListener('click', function () {
          self.openStockPurchaseModal('');
        });
      }
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
      modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

      if (skuSel) {
        skuSel.addEventListener('change', function () {
          var item = (window.NPP_ERP_DATA.inventory || []).find(function (i) { return i.sku === skuSel.value; });
          if (item && costInp) costInp.value = item.hpp || 0;
        });
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var db = window.NPP_ERP_DATA;
          var sku = skuSel.value;
          var qty = parseInt(document.getElementById('stkPurchaseQty').value, 10) || 0;
          var supplierName = document.getElementById('stkPurchaseSupplier').value;
          var buyPrice = Number(document.getElementById('stkPurchaseCost').value) || 0;
          var yearCode = (document.getElementById('stkPurchaseYearCode').value || '').trim();
          var dateVal = document.getElementById('stkPurchaseDate').value || new Date().toISOString().split('T')[0];
          var notesVal = (document.getElementById('stkPurchaseNotes').value || '').trim();

          var invItem = (db.inventory || []).find(function (i) { return i.sku === sku; });
          if (!invItem || qty <= 0) {
            showToast('Pilih produk yang valid dan masukkan qty > 0.');
            return;
          }

          invItem.fisik = (Number(invItem.fisik) || 0) + qty;
          invItem.layak = Math.max(0, invItem.fisik - (Number(invItem.tertahan) || 0));
          invItem.tersedia = Math.max(0, invItem.layak - (Number(invItem.reservasi) || 0));
          if (buyPrice > 0) invItem.hpp = buyPrice;
          if (yearCode) invItem.yearBatchCode = yearCode;
          invItem.lastAudit = dateVal;

          var purchaseId = 'STK-' + dateVal.replace(/-/g, '').slice(0, 6) + '-' + String(Math.floor(Math.random() * 9000) + 1000);
          db.stockPurchases = db.stockPurchases || [];
          db.stockPurchases.unshift({
            id: purchaseId,
            date: dateVal,
            sku: sku,
            skuName: invItem.name,
            qty: qty,
            supplierName: supplierName,
            buyPrice: buyPrice,
            yearBatchCode: yearCode,
            notes: notesVal || 'Pembelian stok langsung dari Master Produk',
            officer: RoleManager.getCurrentRoleConfig().userName
          });

          db.stockLedger = db.stockLedger || [];
          db.stockLedger.unshift({
            id: 'MUT-' + String(Math.floor(Math.random() * 9000) + 1000),
            date: dateVal + ' 09:00',
            sku: sku,
            skuName: invItem.name,
            type: 'MASUK',
            qty: qty,
            refDoc: purchaseId,
            pic: RoleManager.getCurrentRoleConfig().userName,
            finalPhysical: invItem.fisik,
            note: 'Tambah stok / pembelian dari ' + supplierName + ' (Batch ' + yearCode + ') @ ' + formatRupiah(buyPrice)
          });

          ensureDataSchema(db);
          saveDatabase(db);
          addAuditLog('STOCK_PURCHASE_MASTER', purchaseId, 'Menambah stok +' + qty + ' ' + invItem.unit + ' SKU ' + sku + ' dari ' + supplierName + ' (Kode Tahun: ' + yearCode + ')');
          RoleManager.updateSidebarCounters();
          self.updateTabCounts();
          if (self.productsTable) self.productsTable.render();
          closeModal();
          showToast('Stok ' + sku + ' bertambah +' + qty + ' ' + invItem.unit + ' berhasil dicatat!');
        });
      }
    },

    openStockPurchaseModal: function (preSku) {
      var modal = document.getElementById('modalAddStockPurchase');
      if (!modal) return;
      var db = window.NPP_ERP_DATA;
      var skuSel = document.getElementById('stkPurchaseSku');
      var supSel = document.getElementById('stkPurchaseSupplier');
      var costInp = document.getElementById('stkPurchaseCost');
      var qtyInp = document.getElementById('stkPurchaseQty');
      var yearInp = document.getElementById('stkPurchaseYearCode');
      var dateInp = document.getElementById('stkPurchaseDate');

      if (skuSel) {
        skuSel.innerHTML = (db.inventory || []).map(function (item) {
          return '<option value="' + escapeHtml(item.sku) + '">' + escapeHtml(item.sku + ' — ' + item.name + ' (Tersedia: ' + item.tersedia + ')') + '</option>';
        }).join('');
        if (preSku) skuSel.value = preSku;
        var chosen = (db.inventory || []).find(function (i) { return i.sku === skuSel.value; });
        if (chosen && costInp) costInp.value = chosen.hpp || 0;
      }

      if (supSel) {
        supSel.innerHTML = (db.suppliers || []).map(function (s) {
          return '<option value="' + escapeHtml(s.name) + '">' + escapeHtml(s.name) + '</option>';
        }).join('');
      }

      if (qtyInp) qtyInp.value = 10;
      if (yearInp) yearInp.value = new Date().getFullYear() + '-B' + String(new Date().getMonth() + 1).padStart(2, '0');
      if (dateInp) dateInp.value = new Date().toISOString().split('T')[0];

      modal.classList.add('modal-open');
    },

    bindCategoryModal: function () {
      var self = this;
      var openBtn = document.getElementById('btnOpenAddCategoryModal');
      var modal = document.getElementById('modalCategoryForm');
      var closeBtn = document.getElementById('btnCloseCategoryModal');
      var cancelBtn = document.getElementById('btnCancelCategoryModal');
      var form = document.getElementById('formCategoryMaster');
      if (!modal) return;

      var closeModal = function () { modal.classList.remove('modal-open'); };
      if (openBtn) {
        openBtn.addEventListener('click', function () {
          self.openCategoryModal('');
        });
      }
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
      modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var db = window.NPP_ERP_DATA;
          db.categories = db.categories || [];
          var editId = (document.getElementById('catEditId').value || '').trim();
          var catName = (document.getElementById('catNameInput').value || '').trim();
          var subRaw = (document.getElementById('catSubCategoriesInput').value || '').trim();
          var subs = subRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean);

          if (!catName) {
            showToast('Nama kategori utama wajib diisi.');
            return;
          }

          if (editId) {
            var existing = db.categories.find(function (c) { return c.id === editId; });
            if (existing) {
              var oldName = existing.name;
              existing.name = catName;
              existing.subCategories = subs;
              if (oldName !== catName) {
                (db.inventory || []).forEach(function (it) {
                  if (it.category === oldName) it.category = catName;
                });
              }
              addAuditLog('UPDATE_CATEGORY', existing.id, 'Memperbarui kategori ' + catName + ' (' + subs.length + ' sub-kategori)');
              showToast('Kategori ' + catName + ' berhasil diperbarui!');
            }
          } else {
            var nextNum = db.categories.length + 1;
            var newId = 'CAT-' + (nextNum < 10 ? '0' + nextNum : nextNum);
            db.categories.push({ id: newId, name: catName, subCategories: subs });
            addAuditLog('ADD_CATEGORY', newId, 'Menambah kategori baru: ' + catName + ' (' + subs.length + ' sub-kategori)');
            showToast('Kategori baru ' + catName + ' berhasil ditambahkan!');
          }

          ensureDataSchema(db);
          saveDatabase(db);
          self.populateProductCategoryFilter();
          self.updateTabCounts();
          if (self.categoriesTable) self.categoriesTable.render();
          if (self.productsTable) self.productsTable.render();
          closeModal();
        });
      }
    },

    openCategoryModal: function (catId) {
      var modal = document.getElementById('modalCategoryForm');
      if (!modal) return;
      var title = document.getElementById('categoryModalTitle');
      var idInp = document.getElementById('catEditId');
      var nameInp = document.getElementById('catNameInput');
      var subsInp = document.getElementById('catSubCategoriesInput');
      var db = window.NPP_ERP_DATA;

      if (catId) {
        var cat = (db.categories || []).find(function (c) { return c.id === catId; });
        if (cat) {
          if (title) title.textContent = 'Edit Kategori — ' + cat.name;
          if (idInp) idInp.value = cat.id;
          if (nameInp) nameInp.value = cat.name;
          if (subsInp) subsInp.value = (cat.subCategories || []).join(', ');
        }
      } else {
        if (title) title.textContent = 'Tambah Kategori & Sub-Kategori';
        if (idInp) idInp.value = '';
        if (nameInp) nameInp.value = '';
        if (subsInp) subsInp.value = '';
      }
      modal.classList.add('modal-open');
    },

    deleteCategory: function (catId) {
      var db = window.NPP_ERP_DATA;
      var cat = (db.categories || []).find(function (c) { return c.id === catId; });
      if (!cat) return;
      var self = this;
      showConfirmAlert({
        type: 'danger',
        title: 'Hapus Kategori ' + cat.name,
        message: 'Apakah Anda yakin ingin menghapus kategori "' + cat.name + '" beserta daftar sub-kategorinya?',
        confirmText: 'Hapus Kategori',
        confirmClass: 'btn-erp-danger',
        onConfirm: function () {
          db.categories = (db.categories || []).filter(function (c) { return c.id !== catId; });
          saveDatabase(db);
          addAuditLog('DELETE_CATEGORY', catId, 'Menghapus kategori produk: ' + cat.name);
          self.populateProductCategoryFilter();
          self.updateTabCounts();
          if (self.categoriesTable) self.categoriesTable.render();
          showToast('Kategori ' + cat.name + ' telah dihapus.');
        }
      });
    },

    initRacksTable: function () {
      this.racksTable = new TableEngine({
        tbodyId: 'masterRacksTbody',
        paginationId: 'masterRacksPagination',
        searchInputId: 'masterRacksSearch',
        pageSizeSelectId: 'masterRacksPageSize',
        defaultPageSize: 5,
        colSpan: 4,
        getData: function () {
          return window.NPP_ERP_DATA.racks;
        },
        searchFn: function (r, q) {
          return (
            r.code.toLowerCase().indexOf(q) !== -1 ||
            r.zone.toLowerCase().indexOf(q) !== -1 ||
            r.category.toLowerCase().indexOf(q) !== -1 ||
            (r.description || '').toLowerCase().indexOf(q) !== -1
          );
        },
        renderRow: function (r) {
          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(r.code) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(r.zone) + '</span></td>' +
            '<td><span class="badge-status badge-info">' + escapeHtml(r.capacity) + '</span></td>' +
            '<td>' + escapeHtml(r.description || (r.category + ' • ' + (r.tempSpec || '22°C'))) + '</td>' +
            '</tr>'
          );
        }
      });
      this.racksTable.render();
    },

    bindMasterModals: function () {
      var self = this;

      var setupModal = function (openBtnId, modalId, closeBtnId, cancelBtnId, formId, onSubmitFn) {
        var openBtn = document.getElementById(openBtnId);
        var modal = document.getElementById(modalId);
        var closeBtn = document.getElementById(closeBtnId);
        var cancelBtn = document.getElementById(cancelBtnId);
        var form = document.getElementById(formId);

        if (!modal) return;
        var closeModal = function () { modal.classList.remove('modal-open'); };

        if (openBtn) {
          openBtn.addEventListener('click', function () {
            modal.classList.add('modal-open');
          });
        }
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
        modal.addEventListener('click', function (e) {
          if (e.target === modal) closeModal();
        });
        if (form) {
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            onSubmitFn(form, closeModal);
          });
        }
      };

      // 1. Modal Tambah Pelanggan
      setupModal(
        'btnOpenAddCustomerModal',
        'modalAddCustomer',
        'closeAddCustomerModal',
        'cancelAddCustomerBtn',
        'formAddCustomer',
        function (form, closeModal) {
          var db = window.NPP_ERP_DATA;
          var newId = 'CUST-00' + (db.customers.length + 1);
          var newCust = {
            id: newId,
            name: document.getElementById('custNameInput').value.trim(),
            pic: document.getElementById('custPicInput').value.trim(),
            rolePic: 'Procurement Manager',
            phone: document.getElementById('custPhoneInput').value.trim(),
            email: document.getElementById('custEmailInput').value.trim(),
            address: document.getElementById('custAddressInput').value.trim(),
            npwp: document.getElementById('custNpwpInput').value.trim(),
            paymentTerm: document.getElementById('custTopInput').value,
            sector: 'Industri & Korporasi B2B',
            creditLimit: 500000000,
            status: 'Aktif'
          };
          db.customers.unshift(newCust);
          saveDatabase(db);
          addAuditLog('ADD_MASTER_CUSTOMER', newId, 'Menambahkan pelanggan B2B baru: ' + newCust.name);
          self.updateTabCounts();
          self.customersTable.currentPage = 1;
          self.customersTable.render();
          form.reset();
          closeModal();
          showToast('Pelanggan baru ' + newCust.name + ' (' + newId + ') berhasil ditambahkan!');
        }
      );

      // 2. Modal Tambah Supplier
      setupModal(
        'btnOpenAddSupplierModal',
        'modalAddSupplier',
        'closeAddSupplierModal',
        'cancelAddSupplierBtn',
        'formAddSupplier',
        function (form, closeModal) {
          var db = window.NPP_ERP_DATA;
          var newId = 'SUP-00' + (db.suppliers.length + 1);
          var newSup = {
            id: newId,
            name: document.getElementById('supNameInput').value.trim(),
            origin: document.getElementById('supOriginInput').value.trim(),
            pic: document.getElementById('supPicInput').value.trim(),
            phone: document.getElementById('supPhoneInput').value.trim(),
            email: document.getElementById('supEmailInput').value.trim(),
            bankAccount: document.getElementById('supBankInput').value.trim(),
            leadTimeDays: parseInt(document.getElementById('supLeadTimeInput').value, 10) || 14,
            category: document.getElementById('supCategoryInput').value.trim() || 'Industrial Power Equipment',
            paymentTerm: 'NET 30',
            status: 'Prinsipal Resmi'
          };
          db.suppliers.unshift(newSup);
          saveDatabase(db);
          addAuditLog('ADD_MASTER_SUPPLIER', newId, 'Menambahkan prinsipal/supplier baru: ' + newSup.name);
          self.updateTabCounts();
          self.suppliersTable.currentPage = 1;
          self.suppliersTable.render();
          form.reset();
          closeModal();
          showToast('Supplier baru ' + newSup.name + ' (' + newId + ') berhasil disimpan!');
        }
      );

      // 3. Modal Tambah Produk & SKU
      setupModal(
        'btnOpenAddProductModal',
        'modalAddProduct',
        'closeAddProductModal',
        'cancelAddProductBtn',
        'formAddProduct',
        function (form, closeModal) {
          var db = window.NPP_ERP_DATA;
          var skuCode = document.getElementById('prodSkuInput').value.trim().toUpperCase();
          var sellPrice = parseFloat(document.getElementById('prodPriceInput').value) || 0;
          var newProd = {
            sku: skuCode,
            name: document.getElementById('prodNameInput').value.trim(),
            category: document.getElementById('prodCategoryInput').value,
            brand: document.getElementById('prodCategoryInput').value.split(' ')[1] || 'NPP',
            unit: document.getElementById('prodUnitInput').value,
            rack: document.getElementById('prodRackInput').value || 'RAK-A01',
            hpp: Math.round(sellPrice * 0.78),
            sellPrice: sellPrice,
            fisik: 0,
            tertahan: 0,
            layak: 0,
            reservasi: 0,
            tersedia: 0,
            minStok: parseInt(document.getElementById('prodMinStokInput').value, 10) || 10,
            webPublished: document.getElementById('prodWebStatusInput').value,
            supplierId: 'SUP-001',
            lastAudit: '2026-11-06'
          };
          db.inventory.unshift(newProd);
          saveDatabase(db);
          addAuditLog('ADD_MASTER_SKU', skuCode, 'Menambahkan Master SKU baru: ' + newProd.name);
          RoleManager.updateSidebarCounters();
          self.updateTabCounts();
          self.productsTable.currentPage = 1;
          self.productsTable.render();
          form.reset();
          closeModal();
          showToast('Master Produk ' + skuCode + ' berhasil ditambahkan ke database!');
        }
      );

      // 4. Modal Tambah Lokasi Rak Gudang
      setupModal(
        'btnOpenAddRackModal',
        'modalAddRack',
        'closeAddRackModal',
        'cancelAddRackBtn',
        'formAddRack',
        function (form, closeModal) {
          var db = window.NPP_ERP_DATA;
          var rackCode = document.getElementById('rackCodeInput').value.trim().toUpperCase();
          var newRack = {
            code: rackCode,
            zone: document.getElementById('rackZoneInput').value.trim(),
            capacity: document.getElementById('rackCapacityInput').value.trim(),
            description: document.getElementById('rackDescInput').value.trim(),
            category: document.getElementById('rackDescInput').value.trim(),
            tempSpec: '22°C Terkendali',
            pic: 'Budi Santoso'
          };
          db.racks.unshift(newRack);
          saveDatabase(db);
          addAuditLog('ADD_MASTER_RACK', rackCode, 'Menambahkan lokasi rak gudang baru: ' + rackCode + ' (' + newRack.zone + ')');
          self.updateTabCounts();
          self.racksTable.currentPage = 1;
          self.racksTable.render();
          form.reset();
          closeModal();
          showToast('Lokasi Rak Gudang ' + rackCode + ' berhasil ditambahkan!');
        }
      );
    }
  };

  /* ==========================================================================
     11. INVENTORY CONTROLLER (KHUSUS HALAMAN internal/inventory.html — TUGAS 3.1)
     ========================================================================== */
  var InventoryController = {
    balancesTable: null,
    ledgerTable: null,
    receiptsTable: null,

    init: function () {
      if (!document.getElementById('erpInventoryPage')) return;

      var self = this;
      ensureDataSchema(window.NPP_ERP_DATA);
      this.populateCategoryFilter();
      this.renderFormulaAggregates();
      this.syncGrButtonRBAC();
      this.bindTabSwitching();
      this.initBalancesTable();
      this.initLedgerTable();
      this.initReceiptsTable();
      this.bindCreateGrModal();

      RoleManager.onChange(function () {
        self.syncGrButtonRBAC();
        self.renderFormulaAggregates();
        if (self.balancesTable) self.balancesTable.render();
        if (self.ledgerTable) self.ledgerTable.render();
        if (self.receiptsTable) self.receiptsTable.render();
      });
    },

    populateCategoryFilter: function () {
      var sel = document.getElementById('invFilterCategory');
      if (!sel) return;
      var db = window.NPP_ERP_DATA;
      sel.innerHTML = '<option value="ALL">Semua Kategori Produk</option>' +
        (db.categories || []).map(function (c) {
          return '<option value="' + escapeHtml(c.name) + '">' + escapeHtml(c.name) + '</option>';
        }).join('');
    },

    getSkuStockStatus: function (item) {
      if (item.tersedia <= 0) return 'Habis';
      if (item.tersedia <= item.minStok) return 'Kritis';
      return 'Normal';
    },

    renderFormulaAggregates: function () {
      var db = window.NPP_ERP_DATA;
      var totals = db.inventory.reduce(function (acc, item) {
        acc.fisik += Number(item.fisik) || 0;
        acc.tertahan += Number(item.tertahan) || 0;
        acc.layak += Number(item.layak) || 0;
        acc.reservasi += Number(item.reservasi) || 0;
        acc.tersedia += Number(item.tersedia) || 0;
        return acc;
      }, { fisik: 0, tertahan: 0, layak: 0, reservasi: 0, tersedia: 0 });

      var elFisik = document.getElementById('invSumFisik');
      var elTertahan = document.getElementById('invSumTertahan');
      var elLayak = document.getElementById('invSumLayak');
      var elReservasi = document.getElementById('invSumReservasi');
      var elTersedia = document.getElementById('invSumTersedia');

      if (elFisik) elFisik.textContent = totals.fisik + ' Unit';
      if (elTertahan) elTertahan.textContent = totals.tertahan + ' Unit';
      if (elLayak) elLayak.textContent = totals.layak + ' Unit';
      if (elReservasi) elReservasi.textContent = totals.reservasi + ' Unit';
      if (elTersedia) elTersedia.textContent = totals.tersedia + ' Unit';

      var cSku = document.getElementById('countTabStockSku');
      var cLedger = document.getElementById('countTabStockLedger');
      var cGr = document.getElementById('countTabGoodsReceipt');
      if (cSku) cSku.textContent = db.inventory.length;
      if (cLedger) cLedger.textContent = db.stockLedger.length;
      if (cGr) cGr.textContent = db.goodsReceipts.length;
    },

    syncGrButtonRBAC: function () {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var canReceiveGr = roleCfg.code === 'Operasional' || roleCfg.code === 'Super Admin' || roleCfg.code === 'Gudang' || roleCfg.code === 'Administrator';
      var btnGr = document.getElementById('btnOpenCreateGrModal');

      if (btnGr) {
        btnGr.disabled = !canReceiveGr;
        btnGr.title = canReceiveGr
          ? 'Catat Penerimaan Barang Fisik & Inspeksi QC'
          : 'Hanya peran Operasional atau Super Admin yang dapat mencatat Penerimaan Barang & QC';
      }
    },

    bindTabSwitching: function () {
      var tabBtns = document.querySelectorAll('[data-inv-tab]');
      var tabPanes = document.querySelectorAll('[data-inv-pane]');

      tabBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = btn.getAttribute('data-inv-tab');
          tabBtns.forEach(function (b) {
            b.classList.toggle('erp-tab-btn-active', b.getAttribute('data-inv-tab') === target);
          });
          tabPanes.forEach(function (p) {
            p.classList.toggle('tab-pane-active', p.getAttribute('data-inv-pane') === target);
          });
        });
      });
    },

    initBalancesTable: function () {
      var self = this;
      this.balancesTable = new TableEngine({
        tbodyId: 'invBalancesTbody',
        paginationId: 'invBalancesPagination',
        searchInputId: 'invStockSearch',
        pageSizeSelectId: 'invStockPageSize',
        defaultPageSize: 5,
        colSpan: 10,
        getData: function () {
          return window.NPP_ERP_DATA.inventory;
        },
        searchFn: function (item, q) {
          return (
            item.sku.toLowerCase().indexOf(q) !== -1 ||
            item.name.toLowerCase().indexOf(q) !== -1 ||
            item.category.toLowerCase().indexOf(q) !== -1 ||
            item.rack.toLowerCase().indexOf(q) !== -1
          );
        },
        filters: [
          {
            selectId: 'invFilterCategory',
            match: function (item, val) { return item.category === val; }
          },
          {
            selectId: 'invFilterStatus',
            match: function (item, val) { return self.getSkuStockStatus(item) === val; }
          }
        ],
        renderRow: function (item) {
          var stockStat = self.getSkuStockStatus(item);
          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(item.sku) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(item.name) + '</span></td>' +
            '<td><span class="badge-status badge-neutral">' + escapeHtml(item.rack) + '</span></td>' +
            '<td><strong>' + item.fisik + '</strong> ' + escapeHtml(item.unit) + '</td>' +
            '<td>' +
            (item.tertahan > 0
              ? '<span class="badge-status badge-danger">' + item.tertahan + ' Karantina</span>'
              : '0 ' + escapeHtml(item.unit)) +
            '</td>' +
            '<td><strong>' + item.layak + '</strong> ' + escapeHtml(item.unit) + '</td>' +
            '<td><span class="badge-status badge-info">' + item.reservasi + ' ' + escapeHtml(item.unit) + '</span></td>' +
            '<td><span class="cell-stock-available">' + item.tersedia + ' ' + escapeHtml(item.unit) + '</span></td>' +
            '<td><strong>' + item.minStok + '</strong> ' + escapeHtml(item.unit) + '</td>' +
            '<td>' + renderStatusBadge(stockStat) + '</td>' +
            '</tr>'
          );
        }
      });
      this.balancesTable.render();
    },

    initLedgerTable: function () {
      this.ledgerTable = new TableEngine({
        tbodyId: 'invLedgerTbody',
        paginationId: 'invLedgerPagination',
        searchInputId: 'invLedgerSearch',
        pageSizeSelectId: 'invLedgerPageSize',
        defaultPageSize: 5,
        colSpan: 7,
        getData: function () {
          return window.NPP_ERP_DATA.stockLedger;
        },
        searchFn: function (row, q) {
          return (
            row.id.toLowerCase().indexOf(q) !== -1 ||
            row.refDoc.toLowerCase().indexOf(q) !== -1 ||
            row.sku.toLowerCase().indexOf(q) !== -1 ||
            row.skuName.toLowerCase().indexOf(q) !== -1 ||
            row.type.toLowerCase().indexOf(q) !== -1 ||
            row.pic.toLowerCase().indexOf(q) !== -1 ||
            (row.note || '').toLowerCase().indexOf(q) !== -1
          );
        },
        filters: [
          {
            selectId: 'invFilterLedgerType',
            match: function (row, val) { return row.type.indexOf(val) !== -1; }
          }
        ],
        renderRow: function (row) {
          var qtyNum = Number(row.qty) || 0;
          var qtyFormatted = qtyNum > 0 ? '+' + qtyNum : '' + qtyNum;
          var qtyCls = 'qty-change-lock';
          if (row.type.indexOf('MASUK') !== -1) qtyCls = 'qty-change-plus';
          if (row.type.indexOf('KELUAR') !== -1 || row.type.indexOf('TERTAHAN') !== -1) qtyCls = 'qty-change-minus';

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(row.date) + '</span></td>' +
            '<td><span class="cell-code">' + escapeHtml(row.refDoc) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(row.sku) + '</span></td>' +
            '<td>' + renderStatusBadge(row.type) + '</td>' +
            '<td><span class="' + qtyCls + '">' + escapeHtml(qtyFormatted) + ' Unit</span></td>' +
            '<td><strong>' + (row.finalPhysical != null ? row.finalPhysical : '-') + ' Unit</strong></td>' +
            '<td><strong>' + escapeHtml(row.pic) + '</strong></td>' +
            '</tr>'
          );
        }
      });
      this.ledgerTable.render();
    },

    initReceiptsTable: function () {
      this.receiptsTable = new TableEngine({
        tbodyId: 'invGrTbody',
        paginationId: 'invGrPagination',
        searchInputId: 'invGrSearch',
        pageSizeSelectId: 'invGrPageSize',
        defaultPageSize: 5,
        colSpan: 8,
        getData: function () {
          return window.NPP_ERP_DATA.goodsReceipts;
        },
        searchFn: function (gr, q) {
          return (
            gr.id.toLowerCase().indexOf(q) !== -1 ||
            gr.poSupplierId.toLowerCase().indexOf(q) !== -1 ||
            gr.supplierName.toLowerCase().indexOf(q) !== -1 ||
            gr.sku.toLowerCase().indexOf(q) !== -1 ||
            gr.skuName.toLowerCase().indexOf(q) !== -1 ||
            gr.rackTarget.toLowerCase().indexOf(q) !== -1
          );
        },
        renderRow: function (gr) {
          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(gr.id) + '</span></td>' +
            '<td><span class="cell-code">' + escapeHtml(gr.poSupplierId) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(gr.sku) + '</span></td>' +
            '<td><strong>' + gr.qtyReceived + ' Unit</strong></td>' +
            '<td><span class="badge-status badge-success">' + gr.qtyPassed + ' Lolos QC</span></td>' +
            '<td>' +
            (gr.qtyHold > 0
              ? '<span class="badge-status badge-danger">' + gr.qtyHold + ' Karantina</span>'
              : '0 Hold') +
            '</td>' +
            '<td><span class="badge-status badge-neutral">' + escapeHtml(gr.rackTarget) + '</span></td>' +
            '<td><strong>' + escapeHtml(gr.inspector) + '</strong></td>' +
            '</tr>'
          );
        }
      });
      this.receiptsTable.render();
    },

    bindCreateGrModal: function () {
      var self = this;
      var modal = document.getElementById('createGrModal');
      var openBtn = document.getElementById('btnOpenCreateGrModal');
      var closeBtn = document.getElementById('closeCreateGrModal');
      var cancelBtn = document.getElementById('cancelCreateGrBtn');
      var poSelect = document.getElementById('grPoSelect');
      var skuSelect = document.getElementById('grSkuSelect');
      var passedInput = document.getElementById('grQtyPassed');
      var holdInput = document.getElementById('grQtyHold');
      var form = document.getElementById('createGrForm');

      if (!modal) return;
      var closeModal = function () { modal.classList.remove('modal-open'); };

      if (openBtn) {
        openBtn.addEventListener('click', function () {
          var roleCfg = RoleManager.getCurrentRoleConfig();
          if (roleCfg.code !== 'Operasional' && roleCfg.code !== 'Super Admin' && roleCfg.code !== 'Gudang' && roleCfg.code !== 'Administrator') {
            showToast('Akses ditolak: Hanya peran Operasional atau Super Admin yang dapat mencatat Penerimaan Barang & QC.');
            return;
          }
          self.prepareCreateGrForm();
          modal.classList.add('modal-open');
        });
      }

      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
      });

      if (poSelect) {
        poSelect.addEventListener('change', function () {
          self.populateGrSkuOptions(poSelect.value);
        });
      }
      if (skuSelect) {
        skuSelect.addEventListener('change', function () {
          self.updateGrLivePreview();
        });
      }
      if (passedInput) {
        passedInput.addEventListener('input', function () {
          self.updateGrLivePreview();
        });
      }
      if (holdInput) {
        holdInput.addEventListener('input', function () {
          self.updateGrLivePreview();
        });
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          self.submitCreateGrForm();
        });
      }
    },

    prepareCreateGrForm: function () {
      var db = window.NPP_ERP_DATA;
      var poSelect = document.getElementById('grPoSelect');
      var rackSelect = document.getElementById('grRackSelect');

      // Ambil daftar PO Supplier yang relevan untuk diterima
      var activePos = db.procurements.filter(function (p) {
        return p.statusReceiving !== 'Diterima Penuh';
      });
      if (activePos.length === 0) {
        activePos = db.procurements;
      }

      if (poSelect) {
        poSelect.innerHTML = activePos.map(function (p) {
          return (
            '<option value="' + escapeHtml(p.id) + '">' +
            escapeHtml(p.id) + ' — ' + escapeHtml(p.supplierName) + ' (' + escapeHtml(p.statusReceiving) + ')' +
            '</option>'
          );
        }).join('');
      }

      if (rackSelect) {
        rackSelect.innerHTML = db.racks.map(function (r) {
          return '<option value="' + escapeHtml(r.code) + '">' + escapeHtml(r.code) + ' — ' + escapeHtml(r.zone) + '</option>';
        }).join('');
      }

      var firstPoId = activePos[0] ? activePos[0].id : '';
      this.populateGrSkuOptions(firstPoId);
    },

    populateGrSkuOptions: function (poId) {
      var db = window.NPP_ERP_DATA;
      var po = db.procurements.find(function (p) { return p.id === poId; });
      var skuSelect = document.getElementById('grSkuSelect');
      var passedInput = document.getElementById('grQtyPassed');
      var holdInput = document.getElementById('grQtyHold');
      var rackSelect = document.getElementById('grRackSelect');

      if (!skuSelect) return;

      var skuList = [];
      if (po && Array.isArray(po.items) && po.items.length > 0) {
        skuList = po.items.map(function (it) {
          var invObj = db.inventory.find(function (s) { return s.sku === it.sku; });
          return {
            sku: it.sku,
            name: it.name,
            orderedQty: it.qty,
            rack: invObj ? invObj.rack : 'RAK-A01'
          };
        });
      } else {
        skuList = db.inventory.map(function (inv) {
          return { sku: inv.sku, name: inv.name, orderedQty: 10, rack: inv.rack };
        });
      }

      skuSelect.innerHTML = skuList.map(function (s) {
        return (
          '<option value="' + escapeHtml(s.sku) + '" data-ordered-qty="' + s.orderedQty + '" data-default-rack="' + escapeHtml(s.rack) + '">' +
          escapeHtml(s.sku) + ' — ' + escapeHtml(s.name) + ' (Order PO: ' + s.orderedQty + ' Unit)' +
          '</option>'
        );
      }).join('');

      var firstItem = skuList[0];
      if (firstItem) {
        if (passedInput) passedInput.value = firstItem.orderedQty;
        if (holdInput) holdInput.value = 0;
        if (rackSelect) rackSelect.value = firstItem.rack;
      }

      this.updateGrLivePreview();
    },

    updateGrLivePreview: function () {
      var db = window.NPP_ERP_DATA;
      var skuSelect = document.getElementById('grSkuSelect');
      var passedInput = document.getElementById('grQtyPassed');
      var holdInput = document.getElementById('grQtyHold');
      var previewEl = document.getElementById('grLiveBalancePreview');

      if (!skuSelect || !previewEl) return;
      var skuCode = skuSelect.value;
      var skuObj = db.inventory.find(function (i) { return i.sku === skuCode; });
      if (!skuObj) return;

      var qtyPass = Math.max(0, parseInt(passedInput ? passedInput.value : 0, 10) || 0);
      var qtyHold = Math.max(0, parseInt(holdInput ? holdInput.value : 0, 10) || 0);

      var newFisik = skuObj.fisik + qtyPass + qtyHold;
      var newTertahan = skuObj.tertahan + qtyHold;
      var newLayak = newFisik - newTertahan;
      var newTersedia = newLayak - skuObj.reservasi;

      previewEl.textContent =
        'Simulasi Saldo Baru ' + skuObj.sku + ' -> Fisik: ' + newFisik +
        ' | Tertahan: ' + newTertahan +
        ' | Layak Pakai: ' + newLayak +
        ' | Reservasi: ' + skuObj.reservasi +
        ' | Stok Tersedia (ATP): ' + newTersedia + ' ' + skuObj.unit;
    },

    submitCreateGrForm: function () {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();

      var poId = document.getElementById('grPoSelect').value;
      var skuCode = document.getElementById('grSkuSelect').value;
      var qtyPass = Math.max(0, parseInt(document.getElementById('grQtyPassed').value, 10) || 0);
      var qtyHold = Math.max(0, parseInt(document.getElementById('grQtyHold').value, 10) || 0);
      var totalReceived = qtyPass + qtyHold;
      var rackTarget = document.getElementById('grRackSelect').value || 'RAK-A01';
      var receivingType = document.getElementById('grReceivingStatusSelect').value || 'Diterima Penuh';
      var notes = document.getElementById('grNotesInput').value.trim();

      if (totalReceived <= 0) {
        showToast('Jumlah total fisik diterima (Lolos QC + Karantina) harus lebih dari 0.');
        return;
      }

      var po = db.procurements.find(function (p) { return p.id === poId; });
      var skuObj = db.inventory.find(function (i) { return i.sku === skuCode; });
      if (!skuObj) return;

      // 1. Update 5 Saldo Stok di Master Inventory sesuai rumus matematis HLD
      skuObj.fisik += totalReceived;
      skuObj.tertahan += qtyHold;
      skuObj.layak = skuObj.fisik - skuObj.tertahan;
      skuObj.tersedia = skuObj.layak - skuObj.reservasi;
      skuObj.rack = rackTarget;
      skuObj.lastAudit = '2026-11-06';

      var pad4 = function (n) {
        var s = String(n);
        while (s.length < 4) s = '0' + s;
        return s;
      };
      var newGrId = 'GR-202611-' + pad4(db.goodsReceipts.length + 1);

      // 2. Simpan dokumen Goods Receipt (GR-YYYYMM-XXXX)
      db.goodsReceipts.unshift({
        id: newGrId,
        poSupplierId: po ? po.id : poId,
        supplierName: po ? po.supplierName : 'Prinsipal Resmi NPP',
        date: '2026-11-06',
        inspector: roleCfg.userName,
        sku: skuObj.sku,
        skuName: skuObj.name,
        qtyReceived: totalReceived,
        qtyPassed: qtyPass,
        qtyHold: qtyHold,
        rackTarget: rackTarget,
        notes: notes || ('Lolos QC: ' + qtyPass + ' ' + skuObj.unit + ', Karantina: ' + qtyHold + ' ' + skuObj.unit)
      });

      // 3. Catat ke Buku Besar Mutasi (Stock Ledger)
      if (qtyPass > 0) {
        db.stockLedger.unshift({
          id: 'MUT-' + (100 + db.stockLedger.length + 1),
          date: '2026-11-06 15:20',
          sku: skuObj.sku,
          skuName: skuObj.name,
          type: 'MASUK',
          qty: qtyPass,
          finalPhysical: skuObj.fisik,
          refDoc: newGrId,
          pic: roleCfg.userName,
          note: 'Penerimaan layak pakai dari ' + (po ? po.id : poId) + ' ke ' + rackTarget
        });
      }
      if (qtyHold > 0) {
        db.stockLedger.unshift({
          id: 'MUT-' + (100 + db.stockLedger.length + 1),
          date: '2026-11-06 15:21',
          sku: skuObj.sku,
          skuName: skuObj.name,
          type: 'TERTAHAN',
          qty: qtyHold,
          finalPhysical: skuObj.fisik,
          refDoc: newGrId,
          pic: roleCfg.userName,
          note: 'Unit karantina/belum lolos QC diisolasi ke RAK-QC (' + (notes || 'Klaim Prinsipal') + ')'
        });
      }

      // 4. Perbarui status penerimaan pada PO Supplier terkait
      if (po) {
        po.statusReceiving = receivingType;
      }

      // 5. Cek otomatis apakah ada PO Pelanggan berstatus 'Menunggu Pengadaan' yang kini bisa dipenuhi
      db.orders.forEach(function (order) {
        if (order.statusPemenuhan === 'Menunggu Pengadaan') {
          var needsThisSku = (order.items || []).find(function (it) { return it.sku === skuObj.sku; });
          if (needsThisSku && skuObj.tersedia >= needsThisSku.qty) {
            skuObj.reservasi += needsThisSku.qty;
            skuObj.tersedia = skuObj.layak - skuObj.reservasi;
            order.statusPemenuhan = 'Stok Direservasi';
            if (order.statusApproval === 'Disetujui') {
              order.statusPengiriman = 'Siap Kirim Gudang';
            }
          }
        }
      });

      saveDatabase(db);
      addAuditLog(
        'QC_GOODS_RECEIPT',
        newGrId,
        'Mencatat GR & QC ' + skuObj.sku + ' sebanyak ' + totalReceived + ' ' + skuObj.unit +
          ' (Lolos: ' + qtyPass + ', Karantina: ' + qtyHold + ') dari ' + (po ? po.id : poId)
      );

      RoleManager.updateSidebarCounters();
      this.renderFormulaAggregates();
      if (this.balancesTable) this.balancesTable.render();
      if (this.ledgerTable) this.ledgerTable.render();
      if (this.receiptsTable) this.receiptsTable.render();

      var modal = document.getElementById('createGrModal');
      if (modal) modal.classList.remove('modal-open');

      showToast('Penerimaan Barang ' + newGrId + ' berhasil disimpan & 5 Saldo Stok diperbarui!');
    }
  };

  /* ==========================================================================
     12. OPX & INCOME CONTROLLER (MENGGANTIKAN PENGADAAN SUPPLIER — internal/procurement.html)
     ========================================================================== */
  var OpxIncomeController = {
    opxTable: null,
    incomeTable: null,

    init: function () {
      if (!document.getElementById('erpOpxIncomePage')) return;

      var self = this;
      ensureDataSchema(window.NPP_ERP_DATA);
      this.syncRBAC();
      this.renderKPIs();
      this.bindTabSwitching();
      this.initOpxTable();
      this.initIncomeTable();
      this.bindModals();

      RoleManager.onChange(function () {
        self.syncRBAC();
        self.renderKPIs();
        if (self.opxTable) self.opxTable.render();
        if (self.incomeTable) self.incomeTable.render();
      });
    },

    syncRBAC: function () {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var lockCard = document.getElementById('opxRbacLockCard');
      var mainContent = document.getElementById('opxMainContent');
      var canAccess = Boolean(roleCfg.canAccessBilling);
      if (lockCard) lockCard.classList.toggle('erp-hidden', canAccess);
      if (mainContent) mainContent.classList.toggle('erp-hidden', !canAccess);
    },

    getCombinedIncomeList: function () {
      var db = window.NPP_ERP_DATA;
      var autoIncomes = (db.invoices || []).filter(function (inv) {
        return String(inv.status || '').toLowerCase() === 'lunas';
      }).map(function (inv) {
        return {
          id: 'AUT-' + inv.id,
          date: inv.invoiceDate || '-',
          source: 'Invoice Lunas',
          refNo: inv.id,
          description: (inv.customerName || '-') + ' (' + (inv.orderId || '-') + ')',
          amount: Number(inv.total) || 0,
          account: inv.bankRef || inv.bankAccount || 'BCA 521-098-7741',
          isManual: false
        };
      });

      var manualList = (db.manualIncomes || []).map(function (m) {
        return {
          id: m.id,
          date: m.date || '-',
          source: 'Input Manual',
          refNo: m.id,
          description: m.description || '-',
          amount: Number(m.amount) || 0,
          account: m.account || 'BCA 521-098-7741',
          isManual: true
        };
      });

      return autoIncomes.concat(manualList).sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      });
    },

    renderKPIs: function () {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var opxList = db.opxRecords || [];
      var incomeList = this.getCombinedIncomeList();
      var paidInvoices = (db.invoices || []).filter(function (i) {
        return String(i.status || '').toLowerCase() === 'lunas';
      });

      var totalIncome = incomeList.reduce(function (sum, it) { return sum + (Number(it.amount) || 0); }, 0);
      var totalOpx = opxList.reduce(function (sum, it) { return sum + (Number(it.amount) || 0); }, 0);
      var netBalance = totalIncome - totalOpx;

      var elInc = document.getElementById('kpiTotalIncomeVal');
      var elOpx = document.getElementById('kpiTotalOpxVal');
      var elNet = document.getElementById('kpiNetBalanceVal');
      var elPaid = document.getElementById('kpiPaidInvoiceCount');
      var cOpx = document.getElementById('countTabOpx');
      var cInc = document.getElementById('countTabIncome');

      if (elInc) elInc.textContent = roleCfg.canViewPrice ? formatRupiah(totalIncome) : 'Terproteksi';
      if (elOpx) elOpx.textContent = roleCfg.canViewPrice ? formatRupiah(totalOpx) : 'Terproteksi';
      if (elNet) elNet.textContent = roleCfg.canViewPrice ? formatRupiah(netBalance) : 'Terproteksi';
      if (elPaid) elPaid.textContent = paidInvoices.length + ' Invoice';
      if (cOpx) cOpx.textContent = opxList.length;
      if (cInc) cInc.textContent = incomeList.length;
    },

    bindTabSwitching: function () {
      var tabBtns = document.querySelectorAll('[data-fin-tab]');
      var tabPanes = document.querySelectorAll('[data-fin-pane]');
      tabBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = btn.getAttribute('data-fin-tab');
          tabBtns.forEach(function (b) {
            b.classList.toggle('erp-tab-btn-active', b.getAttribute('data-fin-tab') === target);
          });
          tabPanes.forEach(function (p) {
            p.classList.toggle('tab-pane-active', p.getAttribute('data-fin-pane') === target);
          });
        });
      });
    },

    initOpxTable: function () {
      var self = this;
      this.opxTable = new TableEngine({
        tbodyId: 'opxTableBody',
        paginationId: 'opxPagination',
        searchInputId: 'opxSearchInput',
        pageSizeSelectId: 'opxPageSize',
        defaultPageSize: 5,
        colSpan: 7,
        getData: function () {
          return window.NPP_ERP_DATA.opxRecords || [];
        },
        filters: [
          {
            selectId: 'opxCategoryFilter',
            match: function (item, val) { return item.category === val; }
          }
        ],
        searchFn: function (item, q) {
          return (
            (item.id || '').toLowerCase().indexOf(q) !== -1 ||
            (item.category || '').toLowerCase().indexOf(q) !== -1 ||
            (item.description || '').toLowerCase().indexOf(q) !== -1 ||
            (item.proofNote || '').toLowerCase().indexOf(q) !== -1 ||
            (item.createdBy || '').toLowerCase().indexOf(q) !== -1
          );
        },
        renderRow: function (item) {
          return (
            '<tr>' +
            '<td>' + escapeHtml(item.date || '-') + '</td>' +
            '<td><span class="badge-status badge-warning">' + escapeHtml(item.category || 'Lainnya') + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(item.description || '-') + '</span><span class="cell-subtext">' + escapeHtml(item.id) + '</span></td>' +
            '<td class="col-financial"><span class="cell-money">' + formatMoneyRBAC(item.amount, false) + '</span></td>' +
            '<td><span class="cell-subtext">' + escapeHtml(item.proofNote || '-') + '</span></td>' +
            '<td>' + escapeHtml(item.createdBy || '-') + '</td>' +
            '<td><div class="erp-action-btns"><button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-del-opx="' + escapeHtml(item.id) + '">Hapus</button></div></td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('opxTableBody');
          if (!tbody) return;
          tbody.querySelectorAll('[data-del-opx]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.deleteOpx(btn.getAttribute('data-del-opx'));
            });
          });
        }
      });
      this.opxTable.render();
    },

    initIncomeTable: function () {
      var self = this;
      this.incomeTable = new TableEngine({
        tbodyId: 'incomeTableBody',
        paginationId: 'incomePagination',
        searchInputId: 'incomeSearchInput',
        pageSizeSelectId: 'incomePageSize',
        defaultPageSize: 5,
        colSpan: 7,
        getData: function () {
          return self.getCombinedIncomeList();
        },
        filters: [
          {
            selectId: 'incomeSourceFilter',
            match: function (item, val) { return item.source === val; }
          }
        ],
        searchFn: function (item, q) {
          return (
            (item.refNo || '').toLowerCase().indexOf(q) !== -1 ||
            (item.source || '').toLowerCase().indexOf(q) !== -1 ||
            (item.description || '').toLowerCase().indexOf(q) !== -1 ||
            (item.account || '').toLowerCase().indexOf(q) !== -1
          );
        },
        renderRow: function (item) {
          var badgeCls = item.isManual ? 'badge-info' : 'badge-success';
          var actionCell = item.isManual
            ? '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-del-inc="' + escapeHtml(item.id) + '">Hapus</button>'
            : '<a href="billing-print.html?id=' + encodeURIComponent(item.refNo) + '" class="btn-erp btn-erp-secondary btn-erp-sm">Lihat Invoice</a>';

          return (
            '<tr>' +
            '<td>' + escapeHtml(item.date || '-') + '</td>' +
            '<td><span class="badge-status ' + badgeCls + '">' + escapeHtml(item.source) + '</span></td>' +
            '<td><span class="cell-code">' + escapeHtml(item.refNo) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(item.description) + '</span></td>' +
            '<td class="col-financial"><span class="cell-money">' + formatMoneyRBAC(item.amount, false) + '</span></td>' +
            '<td>' + escapeHtml(item.account || '-') + '</td>' +
            '<td><div class="erp-action-btns">' + actionCell + '</div></td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('incomeTableBody');
          if (!tbody) return;
          tbody.querySelectorAll('[data-del-inc]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.deleteManualIncome(btn.getAttribute('data-del-inc'));
            });
          });
        }
      });
      this.incomeTable.render();
    },

    bindModals: function () {
      var self = this;

      // Modal Add OPX
      var opxModal = document.getElementById('modalAddOpx');
      var opxOpenBtn = document.getElementById('btnOpenAddOpxModal');
      var opxCloseBtn = document.getElementById('btnCloseOpxModal');
      var opxCancelBtn = document.getElementById('btnCancelOpxModal');
      var opxForm = document.getElementById('formAddOpx');

      if (opxModal) {
        var closeOpx = function () { opxModal.classList.remove('modal-open'); };
        if (opxOpenBtn) {
          opxOpenBtn.addEventListener('click', function () {
            var dInp = document.getElementById('opxDateInput');
            if (dInp) dInp.value = new Date().toISOString().split('T')[0];
            opxModal.classList.add('modal-open');
          });
        }
        if (opxCloseBtn) opxCloseBtn.addEventListener('click', closeOpx);
        if (opxCancelBtn) opxCancelBtn.addEventListener('click', closeOpx);
        opxModal.addEventListener('click', function (e) { if (e.target === opxModal) closeOpx(); });

        if (opxForm) {
          opxForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var db = window.NPP_ERP_DATA;
            var dateVal = document.getElementById('opxDateInput').value || new Date().toISOString().split('T')[0];
            var catVal = document.getElementById('opxCategoryInput').value;
            var descVal = (document.getElementById('opxDescInput').value || '').trim();
            var amtVal = Number(document.getElementById('opxAmountInput').value) || 0;
            var proofVal = (document.getElementById('opxProofInput').value || '').trim();

            if (!descVal || amtVal <= 0) {
              showToast('Keterangan dan nominal OPX wajib diisi.');
              return;
            }

            var newId = 'OPX-' + dateVal.replace(/-/g, '').slice(0, 6) + '-' + String(Math.floor(Math.random() * 9000) + 1000);
            db.opxRecords = db.opxRecords || [];
            db.opxRecords.unshift({
              id: newId,
              date: dateVal,
              category: catVal,
              description: descVal,
              amount: amtVal,
              proofNote: proofVal || '-',
              createdBy: RoleManager.getCurrentRoleConfig().userName
            });

            saveDatabase(db);
            addAuditLog('ADD_OPX', newId, 'Mencatat OPX ' + catVal + ' senilai ' + formatRupiah(amtVal) + ' (' + descVal + ')');
            self.renderKPIs();
            if (self.opxTable) self.opxTable.render();
            opxForm.reset();
            closeOpx();
            showToast('Catatan OPX ' + newId + ' berhasil disimpan!');
          });
        }
      }

      // Modal Add Manual Income
      var incModal = document.getElementById('modalAddManualIncome');
      var incOpenBtn = document.getElementById('btnOpenAddIncomeModal');
      var incCloseBtn = document.getElementById('btnCloseIncomeModal');
      var incCancelBtn = document.getElementById('btnCancelIncomeModal');
      var incForm = document.getElementById('formAddManualIncome');

      if (incModal) {
        var closeInc = function () { incModal.classList.remove('modal-open'); };
        if (incOpenBtn) {
          incOpenBtn.addEventListener('click', function () {
            var dInp = document.getElementById('incDateInput');
            if (dInp) dInp.value = new Date().toISOString().split('T')[0];
            incModal.classList.add('modal-open');
          });
        }
        if (incCloseBtn) incCloseBtn.addEventListener('click', closeInc);
        if (incCancelBtn) incCancelBtn.addEventListener('click', closeInc);
        incModal.addEventListener('click', function (e) { if (e.target === incModal) closeInc(); });

        if (incForm) {
          incForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var db = window.NPP_ERP_DATA;
            var dateVal = document.getElementById('incDateInput').value || new Date().toISOString().split('T')[0];
            var amtVal = Number(document.getElementById('incAmountInput').value) || 0;
            var descVal = (document.getElementById('incDescInput').value || '').trim();
            var accVal = document.getElementById('incAccountInput').value;

            if (!descVal || amtVal <= 0) {
              showToast('Keterangan dan nominal pemasukan wajib diisi.');
              return;
            }

            var newId = 'INC-' + dateVal.replace(/-/g, '').slice(0, 6) + '-' + String(Math.floor(Math.random() * 9000) + 1000);
            db.manualIncomes = db.manualIncomes || [];
            db.manualIncomes.unshift({
              id: newId,
              date: dateVal,
              description: descVal,
              amount: amtVal,
              account: accVal,
              createdBy: RoleManager.getCurrentRoleConfig().userName
            });

            saveDatabase(db);
            addAuditLog('ADD_INCOME_MANUAL', newId, 'Menambah pemasukan manual senilai ' + formatRupiah(amtVal) + ' (' + descVal + ')');
            self.renderKPIs();
            if (self.incomeTable) self.incomeTable.render();
            incForm.reset();
            closeInc();
            showToast('Pemasukan manual ' + newId + ' berhasil disimpan!');

            // Pindah ke tab Income agar user langsung melihat hasil input
            var incTabBtn = document.querySelector('[data-fin-tab="income"]');
            if (incTabBtn) incTabBtn.click();
          });
        }
      }
    },

    deleteOpx: function (opxId) {
      var db = window.NPP_ERP_DATA;
      var target = (db.opxRecords || []).find(function (o) { return o.id === opxId; });
      if (!target) return;
      var self = this;
      showConfirmAlert({
        type: 'danger',
        title: 'Hapus Catatan OPX',
        message: 'Hapus catatan pengeluaran "' + target.description + '" (' + formatRupiah(target.amount) + ')?',
        confirmText: 'Hapus',
        confirmClass: 'btn-erp-danger',
        onConfirm: function () {
          db.opxRecords = (db.opxRecords || []).filter(function (o) { return o.id !== opxId; });
          saveDatabase(db);
          addAuditLog('DELETE_OPX', opxId, 'Menghapus catatan OPX: ' + target.description);
          self.renderKPIs();
          if (self.opxTable) self.opxTable.render();
          showToast('Catatan OPX berhasil dihapus.');
        }
      });
    },

    deleteManualIncome: function (incId) {
      var db = window.NPP_ERP_DATA;
      var target = (db.manualIncomes || []).find(function (m) { return m.id === incId; });
      if (!target) return;
      var self = this;
      showConfirmAlert({
        type: 'danger',
        title: 'Hapus Pemasukan Manual',
        message: 'Hapus pemasukan "' + target.description + '" (' + formatRupiah(target.amount) + ')?',
        confirmText: 'Hapus',
        confirmClass: 'btn-erp-danger',
        onConfirm: function () {
          db.manualIncomes = (db.manualIncomes || []).filter(function (m) { return m.id !== incId; });
          saveDatabase(db);
          addAuditLog('DELETE_INCOME_MANUAL', incId, 'Menghapus income manual: ' + target.description);
          self.renderKPIs();
          if (self.incomeTable) self.incomeTable.render();
          showToast('Pemasukan manual berhasil dihapus.');
        }
      });
    }
  };
  var ProcurementController = OpxIncomeController;

  /* ==========================================================================
     13. DELIVERY CONTROLLER (KHUSUS HALAMAN internal/delivery.html — TUGAS 4.1)
     ========================================================================== */
  var DeliveryController = {
    table: null,

    init: function () {
      if (!document.getElementById('erpDeliveryPage')) return;

      var self = this;
      ensureDataSchema(window.NPP_ERP_DATA);
      this.renderDeliveryKPIs();
      this.syncDeliveryRBAC();
      this.initDeliveryTable();
      this.bindCreateDeliveryModal();
      this.bindUploadBastModal();

      RoleManager.onChange(function () {
        self.renderDeliveryKPIs();
        self.syncDeliveryRBAC();
        if (self.table) self.table.render();
      });
    },

    renderDeliveryKPIs: function () {
      var db = window.NPP_ERP_DATA;
      var totalSj = db.deliveries.length;
      var inTransit = db.deliveries.filter(function (d) { return d.status === 'Sedang Dikirim'; }).length;
      var completedBast = db.deliveries.filter(function (d) { return d.status === 'Terkirim & BAST'; }).length;
      var totalUnits = db.deliveries.reduce(function (acc, d) {
        var q = (d.items || []).reduce(function (s, it) { return s + (Number(it.qty) || 0); }, 0);
        return acc + q;
      }, 0);

      var elTotal = document.getElementById('kpiTotalDeliveries');
      if (elTotal) elTotal.textContent = totalSj + ' Dokumen';

      var elTransit = document.getElementById('kpiInTransitDeliveries');
      if (elTransit) elTransit.textContent = inTransit + ' Pengiriman';

      var elBast = document.getElementById('kpiCompletedBast');
      if (elBast) elBast.textContent = completedBast + ' Selesai';

      var elUnits = document.getElementById('kpiTotalDeliveredUnits');
      if (elUnits) elUnits.textContent = totalUnits.toLocaleString('id-ID') + ' Unit';
    },

    syncDeliveryRBAC: function () {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var createBtn = document.getElementById('btnOpenCreateDelivery');
      var rbacNotice = document.getElementById('deliveryRbacNotice');

      var canCreate = roleCfg.code === 'Operasional' || roleCfg.code === 'Super Admin' || roleCfg.code === 'Gudang' || roleCfg.code === 'Administrator';
      if (createBtn) {
        createBtn.disabled = !canCreate;
        createBtn.title = canCreate
          ? 'Terbitkan Surat Jalan Pengiriman Baru'
          : 'Hanya dapat dilakukan oleh divisi Operasional atau Super Admin';
        if (!canCreate) {
          createBtn.classList.add('btn-disabled');
        } else {
          createBtn.classList.remove('btn-disabled');
        }
      }

      if (rbacNotice) {
        if (!canCreate) {
          rbacNotice.classList.remove('erp-hidden');
          rbacNotice.innerHTML =
            '<div class="erp-notice-box">' +
            '<strong>Mode Peninjauan (RBAC):</strong> Akun aktif (' + escapeHtml(roleCfg.display) +
            ') hanya berhak memantau status pengiriman & mencetak dokumen BAST. Penerbitan Surat Jalan baru dan pengurangan stok fisik dibatasi untuk Operasional & Super Admin.' +
            '</div>';
        } else {
          rbacNotice.classList.add('erp-hidden');
        }
      }
    },

    initDeliveryTable: function () {
      var self = this;
      this.table = new TableEngine({
        getData: function () {
          return window.NPP_ERP_DATA.deliveries || [];
        },
        tbodyId: 'deliveryTableBody',
        paginationId: 'deliveryPagination',
        searchInputId: 'deliverySearchInput',
        pageSizeSelectId: 'deliveryPageSizeSelect',
        colSpan: 7,
        emptyMessage: 'Tidak ada data pengiriman yang sesuai.',
        filters: [
          {
            selectId: 'deliveryFilterStatus',
            match: function (item, val) {
              return !val || item.status === val;
            }
          }
        ],
        searchFn: function (d, q) {
          var text = [
            d.id,
            d.orderId,
            d.clientPoNumber,
            d.customerName,
            d.driverName,
            d.vehiclePlate,
            d.address,
            (d.items || []).map(function (it) { return it.sku + ' ' + it.name; }).join(' ')
          ].join(' ').toLowerCase();
          return text.indexOf(q.toLowerCase()) !== -1;
        },
        renderRow: function (d) {
          var totalItemsQty = (d.items || []).reduce(function (s, it) { return s + (Number(it.qty) || 0); }, 0);
          var itemsSummary = (d.items || []).map(function (it) {
            return escapeHtml(it.name) + ' (' + it.qty + ' ' + (it.unit || 'Unit') + ')';
          }).join('<br>');

          var bastAction = '';
          if (d.status === 'Sedang Dikirim') {
            bastAction =
              '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" onclick="NPP_ERP.DeliveryController.openUploadBastModal(\'' + d.id + '\')">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>' +
              '<span>Upload BAST</span>' +
              '</button>';
          } else {
            bastAction =
              '<span class="badge-status badge-success" title="File BAST: ' + escapeHtml(d.bastFileName || 'BAST Tersimpan') + '">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> ' +
              escapeHtml(d.bastFileName || 'BAST Terverifikasi') +
              '</span>';
          }

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(d.id) + '</span></td>' +
            '<td>' + escapeHtml(d.deliveryDate) + '</td>' +
            '<td><span class="cell-client">' + escapeHtml(d.customerName) + '</span></td>' +
            '<td>' + escapeHtml(d.driverName || d.driver || '-') + ' (' + escapeHtml(d.vehiclePlate || '-') + ')</td>' +
            '<td>Total: ' + totalItemsQty + ' Unit</td>' +
            '<td>' + renderStatusBadge(d.status) + '</td>' +
            '<td>' +
            '<div class="erp-action-btns">' +
            '<button type="button" class="btn-erp btn-erp-primary btn-erp-sm" onclick="NPP_ERP.DeliveryController.openDeliveryPrintPreview(\'' + d.id + '\')">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>' +
            '<span>Cetak / Preview SJ</span>' +
            '</button>' +
            bastAction +
            '</div>' +
            '</td>' +
            '</tr>'
          );
        }
      });
      this.table.render();
    },

    bindCreateDeliveryModal: function () {
      var self = this;
      var openBtn = document.getElementById('btnOpenCreateDelivery');
      var modal = document.getElementById('createDeliveryModal');
      var closeBtns = modal ? modal.querySelectorAll('[data-modal-close]') : [];
      var orderSelect = document.getElementById('deliveryOrderSelect');
      var itemsContainer = document.getElementById('deliveryItemsContainer');
      var customerInfoBox = document.getElementById('deliveryCustomerInfoBox');
      var form = document.getElementById('createDeliveryForm');

      if (openBtn && modal) {
        openBtn.addEventListener('click', function () {
          var roleCfg = RoleManager.getCurrentRoleConfig();
          if (roleCfg.code !== 'Operasional' && roleCfg.code !== 'Super Admin' && roleCfg.code !== 'Gudang' && roleCfg.code !== 'Administrator') {
            showToast('Penerbitan Surat Jalan hanya diizinkan untuk Operasional & Super Admin.');
            return;
          }
          self.populateOrderDropdown();
          modal.classList.add('modal-open');
        });
      }

      closeBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (modal) modal.classList.remove('modal-open');
        });
      });

      if (orderSelect) {
        orderSelect.addEventListener('change', function () {
          var orderId = orderSelect.value;
          var db = window.NPP_ERP_DATA;
          var order = (db.orders || []).find(function (o) { return o.id === orderId; });

          if (!order) {
            if (customerInfoBox) customerInfoBox.innerHTML = '<span class="cell-subtext">Pilih No. PO Pelanggan di atas untuk memuat data pengiriman.</span>';
            if (itemsContainer) itemsContainer.innerHTML = '';
            return;
          }

          var cust = (db.customers || []).find(function (c) { return c.id === order.customerId; }) || {};
          var destAddress = cust.address || order.address || 'Kawasan Industri';
          var destPic = cust.pic || 'PIC Penerima';

          if (customerInfoBox) {
            customerInfoBox.innerHTML =
              '<div class="erp-doc-meta-grid" style="grid-template-columns: 1fr; gap: 8px;">' +
              '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Pelanggan:</span><strong class="erp-doc-meta-val">' + escapeHtml(order.customerName) + '</strong></div>' +
              '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">No. PO Pelanggan:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(order.clientPoNumber) + '</span></div>' +
              '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">PIC Penerima:</span><span class="erp-doc-meta-val">' + escapeHtml(destPic) + ' (' + escapeHtml(cust.phone || '-') + ')</span></div>' +
              '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Alamat Kirim:</span><span class="erp-doc-meta-val">' + escapeHtml(destAddress) + '</span></div>' +
              '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Status PO:</span><span class="erp-doc-meta-val">' + renderStatusBadge(order.statusApproval) + ' ' + renderStatusBadge(order.statusPengiriman) + '</span></div>' +
              '</div>';
          }

          // Pre-populate address field if exists
          var addressInput = document.getElementById('deliveryDestAddress');
          if (addressInput) addressInput.value = destAddress;

          var picInput = document.getElementById('deliveryRecipientPic');
          if (picInput) picInput.value = destPic;

          // Render checklist of items available in this order
          if (itemsContainer) {
            var itemsHtml = (order.items || []).map(function (it, idx) {
              var skuObj = (db.inventory || []).find(function (i) { return i.sku === it.sku; }) || {};
              var curPhysical = skuObj.fisik || 0;
              var curReserved = skuObj.reservasi || 0;
              var maxShip = Math.min(Number(it.qty) || 0, curReserved > 0 ? curReserved : curPhysical);

              return (
                '<div class="erp-delivery-item-row">' +
                '<input type="checkbox" class="delivery-item-check" data-index="' + idx + '" checked id="deliv_check_' + idx + '">' +
                '<div>' +
                '<label for="deliv_check_' + idx + '" style="font-weight:700; cursor:pointer;">' + escapeHtml(it.name) + '</label>' +
                '<div class="cell-subtext">SKU: <span class="cell-code">' + escapeHtml(it.sku) + '</span> • Pesanan SO: ' + it.qty + ' ' + escapeHtml(it.unit || 'Unit') + '</div>' +
                '</div>' +
                '<div>' +
                '<span class="cell-subtext">Fisik: <strong>' + curPhysical + '</strong></span><br>' +
                '<span class="cell-subtext" style="color:var(--erp-gold);">Reservasi: <strong>' + curReserved + '</strong></span>' +
                '</div>' +
                '<div>' +
                '<label class="erp-label" style="font-size:0.75rem; margin-bottom:2px;">Qty Kirim</label>' +
                '<input type="number" class="erp-input delivery-item-qty" data-index="' + idx + '" min="1" max="' + Math.max(1, maxShip) + '" value="' + Math.max(1, maxShip) + '" style="padding:6px 10px; font-weight:700;">' +
                '</div>' +
                '<div class="cell-subtext">' +
                'Rak: ' + escapeHtml(skuObj.rack || 'Gudang') +
                '</div>' +
                '</div>'
              );
            }).join('');

            itemsContainer.innerHTML = itemsHtml || '<p class="cell-subtext">Tidak ada item dalam pesanan ini.</p>';
          }
        });
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          self.handleCreateDeliverySubmit();
        });
      }
    },

    populateOrderDropdown: function () {
      var db = window.NPP_ERP_DATA;
      var select = document.getElementById('deliveryOrderSelect');
      if (!select) return;

      // Filter: Hanya PO yang Disetujui dan pengiriman belum penuh
      var validOrders = (db.orders || []).filter(function (o) {
        return o.statusApproval === 'Disetujui' && o.statusPengiriman !== 'Terkirim Penuh';
      });

      select.innerHTML = '<option value="">-- Pilih PO Pelanggan Terverifikasi --</option>' +
        validOrders.map(function (o) {
          return '<option value="' + escapeHtml(o.id) + '">' + escapeHtml(o.id) + ' — ' + escapeHtml(o.customerName) + ' (' + escapeHtml(o.clientPoNumber) + ')</option>';
        }).join('');

      // Auto trigger change if first available
      if (validOrders.length > 0) {
        select.value = validOrders[0].id;
        var evt = document.createEvent('HTMLEvents');
        evt.initEvent('change', false, true);
        select.dispatchEvent(evt);
      }
    },

    handleCreateDeliverySubmit: function () {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var orderSelect = document.getElementById('deliveryOrderSelect');
      var dateInput = document.getElementById('deliveryDateInput');
      var driverInput = document.getElementById('deliveryDriverInput');
      var plateInput = document.getElementById('deliveryPlateInput');
      var addressInput = document.getElementById('deliveryDestAddress');
      var picInput = document.getElementById('deliveryRecipientPic');
      var typeSelect = document.getElementById('deliveryTypeSelect');
      var notesInput = document.getElementById('deliveryNotesInput');

      var orderId = orderSelect ? orderSelect.value : '';
      var order = (db.orders || []).find(function (o) { return o.id === orderId; });

      if (!order) {
        showToast('Pilih PO Pelanggan yang valid terlebih dahulu.');
        return;
      }

      var driver = (driverInput ? driverInput.value : '').trim() || 'Pak Slamet Riyadi';
      var plate = (plateInput ? plateInput.value : '').trim() || 'B 9482 KXT (Blindvan Box NPP-02)';
      var date = (dateInput ? dateInput.value : '').trim() || new Date().toISOString().split('T')[0];
      var address = (addressInput ? addressInput.value : '').trim() || 'Kawasan Industri';
      var pic = (picInput ? picInput.value : '').trim() || order.customerName;
      var delivType = (typeSelect ? typeSelect.value : 'Pengiriman Penuh');

      // Ambil seluruh baris item yang dicentang
      var rows = document.querySelectorAll('.erp-delivery-item-row');
      var shippedItems = [];
      var validationError = null;

      rows.forEach(function (row) {
        var check = row.querySelector('.delivery-item-check');
        var qtyInput = row.querySelector('.delivery-item-qty');
        if (check && check.checked && qtyInput) {
          var idx = parseInt(check.dataset.index, 10);
          var originalItem = order.items[idx];
          var qtyToShip = parseInt(qtyInput.value, 10) || 0;

          if (qtyToShip <= 0) {
            validationError = 'Kuantitas kirim untuk item ' + originalItem.name + ' harus lebih besar dari 0.';
            return;
          }

          var skuObj = (db.inventory || []).find(function (i) { return i.sku === originalItem.sku; });
          if (!skuObj) {
            validationError = 'SKU ' + originalItem.sku + ' tidak ditemukan di gudang.';
            return;
          }

          if (skuObj.fisik < qtyToShip) {
            validationError = 'Stok Fisik SKU ' + skuObj.sku + ' tidak mencukupi (Fisik: ' + skuObj.fisik + ', Diminta: ' + qtyToShip + ').';
            return;
          }

          shippedItems.push({
            sku: originalItem.sku,
            name: originalItem.name,
            qty: qtyToShip,
            unit: originalItem.unit || 'Unit',
            serialRange: 'SN-' + skuObj.brand + '-' + date.replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000),
            skuObj: skuObj
          });
        }
      });

      if (validationError) {
        showToast('Validasi Gagal: ' + validationError);
        return;
      }

      if (shippedItems.length === 0) {
        showToast('Pilih minimal satu item barang untuk diterbitkan Surat Jalan.');
        return;
      }

      // Generate ID Surat Jalan: SJ-YYYYMM-XXXX
      var d = new Date();
      var yyyymm = d.getFullYear() + '' + ((d.getMonth() + 1) < 10 ? '0' + (d.getMonth() + 1) : (d.getMonth() + 1));
      var count = db.deliveries.length + 1;
      var newSjId = 'SJ-' + yyyymm + '-' + (count < 10 ? '000' + count : (count < 100 ? '00' + count : '0' + count));

      // 1. PENGURANGAN STOK FISIK & RESERVASI ATOMIK
      shippedItems.forEach(function (shipped) {
        var sku = shipped.skuObj;
        var q = shipped.qty;

        sku.fisik = Math.max(0, (sku.fisik || 0) - q);
        sku.reservasi = Math.max(0, (sku.reservasi || 0) - q);
        sku.layak = Math.max(0, (sku.fisik || 0) - (sku.tertahan || 0));
        sku.tersedia = Math.max(0, (sku.layak || 0) - (sku.reservasi || 0));

        // Catat ke Buku Besar Mutasi (Stock Ledger)
        var mutCount = db.stockLedger.length + 1;
        var mutId = 'MUT-' + (mutCount < 10 ? '00' + mutCount : (mutCount < 100 ? '0' + mutCount : '' + mutCount));
        db.stockLedger.unshift({
          id: mutId,
          date: date + ' ' + (d.getHours() < 10 ? '0' + d.getHours() : d.getHours()) + ':' + (d.getMinutes() < 10 ? '0' + d.getMinutes() : d.getMinutes()),
          sku: sku.sku,
          skuName: sku.name,
          type: 'KELUAR',
          qty: -q,
          refDoc: newSjId,
          pic: roleCfg.userName,
          finalPhysical: sku.fisik,
          note: 'Pengiriman via ' + newSjId + ' ke ' + order.customerName
        });
      });

      // 2. Tentukan status pengiriman SO
      // Hitung total unit yang dipesan vs total yang sudah dikirim
      var totalOrderedQty = (order.items || []).reduce(function (s, it) { return s + (Number(it.qty) || 0); }, 0);
      var totalShippedNow = shippedItems.reduce(function (s, it) { return s + it.qty; }, 0);

      var previousShippedQty = (db.deliveries || []).filter(function (deliv) {
        return deliv.orderId === order.id;
      }).reduce(function (acc, deliv) {
        return acc + (deliv.items || []).reduce(function (s, it) { return s + (Number(it.qty) || 0); }, 0);
      }, 0);

      var cumulativeShipped = previousShippedQty + totalShippedNow;
      if (cumulativeShipped >= totalOrderedQty) {
        order.statusPengiriman = 'Sedang Dikirim';
        order.statusPemenuhan = 'Terpenuhi Penuh';
      } else {
        order.statusPengiriman = 'Terkirim Sebagian';
        order.statusPemenuhan = 'Diproses';
      }

      // 3. Masukkan ke db.deliveries
      var deliveryObj = {
        id: newSjId,
        orderId: order.id,
        clientPoNumber: order.clientPoNumber,
        customerName: order.customerName,
        deliveryDate: date,
        driverName: driver,
        vehiclePlate: plate,
        deliveryType: delivType,
        status: 'Sedang Dikirim',
        bastFileName: null,
        address: address,
        recipientPic: pic,
        items: shippedItems.map(function (it) {
          return {
            sku: it.sku,
            name: it.name,
            qty: it.qty,
            unit: it.unit,
            serialRange: it.serialRange
          };
        }),
        notes: (notesInput ? notesInput.value : '').trim() || '-'
      };
      db.deliveries.unshift(deliveryObj);

      // 4. Masukkan ke Arsip Dokumen Digital
      var arcCount = db.archives.length + 1;
      db.archives.unshift({
        id: 'ARC-' + d.getFullYear() + '-' + (arcCount < 10 ? '00' + arcCount : (arcCount < 100 ? '0' + arcCount : '' + arcCount)),
        docType: 'Surat Jalan & BAST',
        docNumber: newSjId,
        refId: order.id,
        partner: order.customerName,
        date: date,
        fileName: 'SuratJalan-' + newSjId + '.pdf',
        uploadedBy: roleCfg.userName
      });

      // 5. Catat Audit Log
      addAuditLog(
        'TERBIT_SURAT_JALAN',
        newSjId,
        'Menerbitkan Surat Jalan ' + newSjId + ' (' + delivType + ') ke ' + order.customerName +
        ' via ' + driver + ' (' + plate + ') • Total ' + totalShippedNow + ' Unit dikurangi atomik dari gudang'
      );

      saveDatabase(db);
      RoleManager.updateSidebarCounters();
      this.renderDeliveryKPIs();
      if (this.table) this.table.render();

      var modal = document.getElementById('createDeliveryModal');
      if (modal) modal.classList.remove('modal-open');

      showToast('Surat Jalan ' + newSjId + ' berhasil diterbitkan! Stok fisik & reservasi otomatis dipotong atomik.');
    },

    bindUploadBastModal: function () {
      var self = this;
      var modal = document.getElementById('uploadBastModal');
      var closeBtns = modal ? modal.querySelectorAll('[data-modal-close]') : [];
      var form = document.getElementById('uploadBastForm');

      closeBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (modal) modal.classList.remove('modal-open');
        });
      });

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var deliveryId = document.getElementById('bastDeliveryIdHidden').value;
          var signer = (document.getElementById('bastSignerInput').value || '').trim();
          var bastDate = (document.getElementById('bastDateInput').value || '').trim() || new Date().toISOString().split('T')[0];
          var fileInput = document.getElementById('bastFileInput');
          var fileName = fileInput && fileInput.files && fileInput.files[0]
            ? fileInput.files[0].name
            : ('BAST-' + deliveryId + '-Signed.pdf');

          self.handleUploadBastSubmit(deliveryId, signer, bastDate, fileName);
        });
      }
    },

    openUploadBastModal: function (deliveryId) {
      var modal = document.getElementById('uploadBastModal');
      if (!modal) {
        window.location.href = 'delivery-bast.html?id=' + encodeURIComponent(deliveryId);
        return;
      }
      var db = window.NPP_ERP_DATA;
      var delivery = (db.deliveries || []).find(function (d) { return d.id === deliveryId; });
      if (!delivery) return;
      var title = document.getElementById('uploadBastModalTitle');
      var hiddenId = document.getElementById('bastDeliveryIdHidden');
      var signerInput = document.getElementById('bastSignerInput');
      var dateInput = document.getElementById('bastDateInput');

      if (title) title.textContent = 'Upload BAST / Bukti Terima — ' + delivery.id;
      if (hiddenId) hiddenId.value = delivery.id;
      if (signerInput) signerInput.value = delivery.recipientPic || delivery.customerName;
      if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

      if (modal) modal.classList.add('modal-open');
    },

    handleUploadBastSubmit: function (deliveryId, signer, bastDate, fileName) {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var delivery = (db.deliveries || []).find(function (d) { return d.id === deliveryId; });
      if (!delivery) return;

      delivery.status = 'Terkirim & BAST';
      delivery.bastFileName = fileName;
      delivery.recipientPic = signer || delivery.recipientPic;

      // Update SO status if all deliveries are BAST
      var order = (db.orders || []).find(function (o) { return o.id === delivery.orderId; });
      if (order) {
        var allDeliveriesForOrder = db.deliveries.filter(function (d) { return d.orderId === order.id; });
        var allBast = allDeliveriesForOrder.every(function (d) { return d.status === 'Terkirim & BAST'; });
        if (allBast && order.statusPemenuhan === 'Terpenuhi Penuh') {
          order.statusPengiriman = 'Terkirim Penuh';
        }

        // Cek apakah order sudah bisa diselesaikan penuh (BAST selesai + Pembayaran Lunas)
        if (order.statusPengiriman === 'Terkirim Penuh' && order.statusPenagihan === 'Lunas') {
          order.statusOrder = 'Selesai';
        }
      }

      // Catat ke Arsip
      var arcCount = db.archives.length + 1;
      db.archives.unshift({
        id: 'ARC-' + new Date().getFullYear() + '-' + (arcCount < 10 ? '00' + arcCount : (arcCount < 100 ? '0' + arcCount : '' + arcCount)),
        docType: 'Surat Jalan & BAST',
        docNumber: delivery.id,
        refId: delivery.orderId,
        partner: delivery.customerName,
        date: bastDate,
        fileName: fileName,
        uploadedBy: roleCfg.userName
      });

      addAuditLog(
        'UPLOAD_BAST',
        delivery.id,
        'Mengunggah berkas BAST fisik (' + fileName + ') ditandatangani oleh ' + signer + ' untuk ' + delivery.customerName
      );

      saveDatabase(db);
      RoleManager.updateSidebarCounters();
      this.renderDeliveryKPIs();
      if (this.table) this.table.render();

      var modal = document.getElementById('uploadBastModal');
      if (modal) modal.classList.remove('modal-open');

      showToast('BAST untuk ' + delivery.id + ' berhasil diverifikasi dan disimpan ke arsip digital!');
    },

    openDeliveryPrintPreview: function (deliveryId) {
      var modal = document.getElementById('modalPreviewSuratJalan');
      if (!modal) {
        window.location.href = 'delivery-print.html?id=' + encodeURIComponent(deliveryId);
        return;
      }
      var db = window.NPP_ERP_DATA;
      var delivery = (db.deliveries || []).find(function (d) { return d.id === deliveryId; });
      if (!delivery) return;

      var container = document.getElementById('previewSuratJalanBody');
      if (!modal || !container) return;

      var order = (db.orders || []).find(function (o) { return o.id === delivery.orderId; }) || {};
      var customer = (db.customers || []).find(function (c) { return c.id === order.customerId; }) || {};

      var itemsRows = (delivery.items || []).map(function (it, idx) {
        return (
          '<tr>' +
          '<td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td><strong>' + escapeHtml(it.sku) + '</strong></td>' +
          '<td><strong>' + escapeHtml(it.name) + '</strong></td>' +
          '<td style="text-align:center; font-family:monospace; font-size:0.75rem;">' + escapeHtml(it.serialRange || '-') + '</td>' +
          '<td style="text-align:center; font-weight:800; font-size:0.95rem;">' + it.qty + '</td>' +
          '<td style="text-align:center;">' + escapeHtml(it.unit || 'Unit') + '</td>' +
          '</tr>'
        );
      }).join('');

      container.innerHTML =
        '<div class="erp-official-doc">' +
        '  <div class="erp-doc-header">' +
        '    <div class="erp-doc-brand">' +
        '      <img src="../assets/logo-npp.webp" alt="PT NPP Logo" class="erp-doc-logo" onerror="this.style.display=\'none\'">' +
        '      <div>' +
        '        <div class="erp-doc-company-name">PT NUSANTARA PUNCAK PERKASA</div>' +
        '        <div class="erp-doc-company-info">Spesialis Sistem Tenaga Industri B2B (Battery, UPS, Stabilizer, Inverter, Solar Panel)</div>' +
        '        <div class="erp-doc-company-info">' + escapeHtml(db.meta.address) + ' • NPWP: ' + escapeHtml(db.meta.npwp) + ' • Telp: (021) 8834-9021</div>' +
        '      </div>' +
        '    </div>' +
        '    <div class="erp-doc-title-block">' +
        '      <div class="erp-doc-title">SURAT JALAN &amp; BAST</div>' +
        '      <div class="erp-doc-number">' + escapeHtml(delivery.id) + '</div>' +
        '      <div class="cell-subtext">Tanggal: ' + escapeHtml(delivery.deliveryDate) + '</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-meta-grid">' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Nama Pelanggan:</span><strong class="erp-doc-meta-val">' + escapeHtml(delivery.customerName) + '</strong></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Alamat Kirim:</span><span class="erp-doc-meta-val">' + escapeHtml(delivery.address || customer.address || 'Kawasan Industri') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">PIC Penerima:</span><span class="erp-doc-meta-val">' + escapeHtml(delivery.recipientPic || customer.pic || '-') + '</span></div>' +
        '    </div>' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">No. PO Pelanggan:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(delivery.clientPoNumber) + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">No. Referensi SO:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(delivery.orderId) + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Kurir / Sopir:</span><span class="erp-doc-meta-val">' + escapeHtml(delivery.driverName) + ' (' + escapeHtml(delivery.vehiclePlate) + ')</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Tipe Pengiriman:</span><span class="erp-doc-meta-val">' + escapeHtml(delivery.deliveryType || 'Standar') + '</span></div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-table-wrap">' +
        '    <table class="erp-doc-table">' +
        '      <thead>' +
        '        <tr>' +
        '          <th style="width:40px; text-align:center;">No</th>' +
        '          <th style="width:130px;">Kode SKU</th>' +
        '          <th>Deskripsi Barang &amp; Spesifikasi Teknis</th>' +
        '          <th style="width:150px; text-align:center;">Nomor Seri Unit (S/N)</th>' +
        '          <th style="width:70px; text-align:center;">Qty</th>' +
        '          <th style="width:60px; text-align:center;">Satuan</th>' +
        '        </tr>' +
        '      </thead>' +
        '      <tbody>' + itemsRows + '</tbody>' +
        '    </table>' +
        '  </div>' +
        '  <div class="erp-doc-notice-box">' +
        '    <strong>Ketentuan Serah Terima:</strong> Dilarang menampilkan harga/nilai komersial pada lembar Surat Jalan fisik ini. Seluruh barang di atas diserahkan dalam kondisi baru, tersegel, dan lolos uji Quality Control. Harap periksa fisik kemasan sebelum menandatangani Berita Acara Serah Terima (BAST).' +
        '  </div>' +
        '  <div class="erp-doc-signatures-4">' +
        '    <div class="erp-signature-box">' +
        '      <div class="erp-signature-role">Diserahkan Oleh (Gudang)</div>' +
        '      <div class="erp-signature-space">' +
        '        <div class="erp-doc-digital-stamp">PT NPP<br>LOGISTIK<br>VERIFIED</div>' +
        '      </div>' +
        '      <div class="erp-signature-signer">Budi Santoso<br><span class="cell-subtext-sm">Kepala Gudang NPP</span></div>' +
        '    </div>' +
        '    <div class="erp-signature-box">' +
        '      <div class="erp-signature-role">Mengetahui (Operasional)</div>' +
        '      <div class="erp-signature-space"></div>' +
        '      <div class="erp-signature-signer">Nadia Pramesti<br><span class="cell-subtext-sm">Sales &amp; Operasional</span></div>' +
        '    </div>' +
        '    <div class="erp-signature-box">' +
        '      <div class="erp-signature-role">Pembawa Barang (Ekspedisi)</div>' +
        '      <div class="erp-signature-space"></div>' +
        '      <div class="erp-signature-signer">' + escapeHtml(delivery.driverName) + '<br><span class="cell-subtext-sm">' + escapeHtml(delivery.vehiclePlate) + '</span></div>' +
        '    </div>' +
        '    <div class="erp-signature-box">' +
        '      <div class="erp-signature-role">Diterima Oleh (Pelanggan)</div>' +
        '      <div class="erp-signature-space"></div>' +
        '      <div class="erp-signature-signer">' + escapeHtml(delivery.recipientPic || customer.pic || '(Nama Jelas & Cap)') + '<br><span class="cell-subtext-sm">Tgl: ........................</span></div>' +
        '    </div>' +
        '  </div>' +
        '</div>';

      modal.classList.add('modal-open');
    }
  };

  /* ==========================================================================
     14. BILLING CONTROLLER (KHUSUS HALAMAN internal/billing.html — TUGAS 4.2)
     ========================================================================== */
  var BillingController = {
    table: null,

    init: function () {
      if (!document.getElementById('erpBillingPage')) return;

      var self = this;
      ensureDataSchema(window.NPP_ERP_DATA);
      this.checkBillingRBAC();
      this.renderBillingKPIs();
      this.initBillingTable();
      this.bindCreateInvoiceModal();
      this.bindPaymentModal();

      RoleManager.onChange(function () {
        self.checkBillingRBAC();
        self.renderBillingKPIs();
        if (self.table) self.table.render();
      });
    },

    checkBillingRBAC: function () {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var mainContent = document.getElementById('billingMainContent');
      var lockCard = document.getElementById('billingRbacLockCard');
      var createBtn = document.getElementById('btnOpenCreateInvoice');

      var isRestricted = !roleCfg.canAccessBilling;

      if (mainContent) mainContent.classList.toggle('erp-hidden', isRestricted);
      if (lockCard) lockCard.classList.toggle('erp-hidden', !isRestricted);

      // Hak membuat invoice: Finance & Super Admin
      var canCreate = roleCfg.code === 'Finance' || roleCfg.code === 'Super Admin' || roleCfg.code === 'Administrator';
      if (createBtn) {
        createBtn.disabled = !canCreate;
        createBtn.title = canCreate
          ? 'Terbitkan Invoice Resmi Baru'
          : 'Hanya dapat dilakukan oleh divisi Finance atau Super Admin';
        if (!canCreate) {
          createBtn.classList.add('btn-disabled');
        } else {
          createBtn.classList.remove('btn-disabled');
        }
      }
    },

    renderBillingKPIs: function () {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();
      if (!roleCfg.canViewPrice) return;

      var totalInvoiced = db.invoices.reduce(function (acc, inv) { return acc + (inv.total || 0); }, 0);
      var unpaidInvoiced = db.invoices.filter(function (i) { return i.status === 'Belum Lunas'; })
        .reduce(function (acc, inv) { return acc + (inv.total || 0); }, 0);
      var overdueInvoiced = db.invoices.filter(function (i) { return i.status === 'Jatuh Tempo'; })
        .reduce(function (acc, inv) { return acc + (inv.total || 0); }, 0);
      var paidInvoiced = db.invoices.reduce(function (acc, inv) { return acc + (inv.paidAmount || (inv.status === 'Lunas' ? inv.total : 0)); }, 0);

      var elTotal = document.getElementById('kpiTotalBilling');
      if (elTotal) elTotal.innerHTML = formatMoneyRBAC(totalInvoiced);

      var elUnpaid = document.getElementById('kpiPendingBilling');
      if (elUnpaid) elUnpaid.innerHTML = formatMoneyRBAC(unpaidInvoiced);

      var elOverdue = document.getElementById('kpiOverdueBilling');
      if (elOverdue) elOverdue.innerHTML = formatMoneyRBAC(overdueInvoiced);

      var elPaid = document.getElementById('kpiPaidBilling');
      if (elPaid) elPaid.innerHTML = formatMoneyRBAC(paidInvoiced);
    },

    initBillingTable: function () {
      var self = this;
      this.table = new TableEngine({
        getData: function () {
          return window.NPP_ERP_DATA.invoices || [];
        },
        tbodyId: 'billingTableBody',
        paginationId: 'billingPagination',
        searchInputId: 'billingSearchInput',
        pageSizeSelectId: 'billingPageSizeSelect',
        colSpan: 7,
        emptyMessage: 'Tidak ada data invoice penagihan yang sesuai.',
        filters: [
          {
            selectId: 'billingFilterStatus',
            match: function (item, val) {
              return !val || item.status === val;
            }
          }
        ],
        searchFn: function (inv, q) {
          var text = [
            inv.id,
            inv.orderId,
            inv.clientPoNumber,
            inv.customerName,
            inv.billingType,
            inv.bankRef,
            inv.status
          ].join(' ').toLowerCase();
          return text.indexOf(q.toLowerCase()) !== -1;
        },
        renderRow: function (inv) {
          var paymentAction = '';
          if (inv.status !== 'Lunas') {
            paymentAction =
              '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" onclick="NPP_ERP.BillingController.openPaymentModal(\'' + inv.id + '\')">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>' +
              '<span>Catat Bayar</span>' +
              '</button>';
          } else {
            paymentAction =
              '<span class="badge-status badge-success">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Lunas 100%' +
              '</span>';
          }

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(inv.id) + '</span></td>' +
            '<td>' + escapeHtml(inv.invoiceDate) + '</td>' +
            '<td><span class="cell-client">' + escapeHtml(inv.customerName) + '</span></td>' +
            '<td class="col-financial"><strong>' + formatMoneyRBAC(inv.total) + '</strong></td>' +
            '<td>' + escapeHtml(inv.bankRef || inv.bankAccount || 'BCA 521-098-7741') + '</td>' +
            '<td>' + renderStatusBadge(inv.status) + '</td>' +
            '<td>' +
            '<div class="erp-action-btns">' +
            '<button type="button" class="btn-erp btn-erp-primary btn-erp-sm" onclick="NPP_ERP.BillingController.openInvoicePrintPreview(\'' + inv.id + '\')">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>' +
            '<span>Cetak / Preview</span>' +
            '</button>' +
            paymentAction +
            '</div>' +
            '</td>' +
            '</tr>'
          );
        }
      });
      this.table.render();
    },

    bindCreateInvoiceModal: function () {
      var self = this;
      var openBtn = document.getElementById('btnOpenCreateInvoice');
      var modal = document.getElementById('createInvoiceModal');
      var closeBtns = modal ? modal.querySelectorAll('[data-modal-close]') : [];
      var orderSelect = document.getElementById('invoiceOrderSelect');
      var typeSelect = document.getElementById('invoiceTypeSelect');
      var form = document.getElementById('createInvoiceForm');

      if (openBtn && modal) {
        openBtn.addEventListener('click', function () {
          var roleCfg = RoleManager.getCurrentRoleConfig();
          if (roleCfg.code !== 'Finance' && roleCfg.code !== 'Super Admin' && roleCfg.code !== 'Administrator') {
            showToast('Penerbitan Invoice resmi hanya diizinkan untuk Finance & Super Admin.');
            return;
          }
          self.populateOrderDropdown();
          modal.classList.add('modal-open');
        });
      }

      closeBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (modal) modal.classList.remove('modal-open');
        });
      });

      if (orderSelect) {
        orderSelect.addEventListener('change', function () {
          self.updateInvoiceCalculations();
        });
      }

      if (typeSelect) {
        typeSelect.addEventListener('change', function () {
          self.updateInvoiceCalculations();
        });
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          self.handleCreateInvoiceSubmit();
        });
      }
    },

    populateOrderDropdown: function () {
      var db = window.NPP_ERP_DATA;
      var select = document.getElementById('invoiceOrderSelect');
      if (!select) return;

      // Filter: Hanya PO yang Disetujui dan belum lunas
      var validOrders = (db.orders || []).filter(function (o) {
        return o.statusApproval === 'Disetujui' && o.statusPenagihan !== 'Lunas';
      });

      select.innerHTML = '<option value="">-- Pilih PO Pelanggan Terverifikasi --</option>' +
        validOrders.map(function (o) {
          return '<option value="' + escapeHtml(o.id) + '">' + escapeHtml(o.id) + ' — ' + escapeHtml(o.customerName) + ' (' + formatRupiah(o.total) + ')</option>';
        }).join('');

      if (validOrders.length > 0) {
        select.value = validOrders[0].id;
        this.updateInvoiceCalculations();
      }
    },

    updateInvoiceCalculations: function () {
      var db = window.NPP_ERP_DATA;
      var orderSelect = document.getElementById('invoiceOrderSelect');
      var typeSelect = document.getElementById('invoiceTypeSelect');
      var summaryBox = document.getElementById('invoiceSummaryCalcBox');
      var dueInput = document.getElementById('invoiceDueDateInput');

      var orderId = orderSelect ? orderSelect.value : '';
      var order = (db.orders || []).find(function (o) { return o.id === orderId; });

      if (!order || !summaryBox) return;

      var cust = (db.customers || []).find(function (c) { return c.id === order.customerId; }) || {};
      var type = typeSelect ? typeSelect.value : 'Pelunasan Penuh (100%)';

      var percentage = 1.0;
      if (type === 'Tagihan DP 30%') percentage = 0.3;
      else if (type === 'Termin Bertahap (50%)') percentage = 0.5;

      var invDpp = Math.round((order.dpp || 0) * percentage);
      var invPpn = Math.round(invDpp * 0.11);
      var invTotal = invDpp + invPpn;

      summaryBox.innerHTML =
        '<div class="modal-summary-row"><span>Total Nilai Kontrak SO:</span><strong>' + formatRupiah(order.total) + '</strong></div>' +
        '<div class="modal-summary-row"><span>Porsi Tagihan:</span><strong>' + escapeHtml(type) + ' (' + Math.round(percentage * 100) + '%)</strong></div>' +
        '<div class="modal-summary-row"><span>DPP Tagihan:</span><strong>' + formatRupiah(invDpp) + '</strong></div>' +
        '<div class="modal-summary-row"><span>PPN 11%:</span><strong>' + formatRupiah(invPpn) + '</strong></div>' +
        '<div class="modal-summary-total"><span>Grand Total Invoice:</span><strong>' + formatRupiah(invTotal) + '</strong></div>' +
        '<div class="erp-doc-terbilang-box" style="margin-top:8px;">Terbilang: <strong>## ' + escapeHtml(terbilang(invTotal)) + ' ##</strong></div>';

      // Hitung rekomendasi tanggal jatuh tempo
      if (dueInput && !dueInput.value) {
        var days = 30;
        if (cust.paymentTerm === 'NET 14') days = 14;
        else if (cust.paymentTerm === 'NET 45') days = 45;
        else if (type === 'Tagihan DP 30%') days = 7;

        var d = new Date();
        d.setDate(d.getDate() + days);
        dueInput.value = d.toISOString().split('T')[0];
      }
    },

    handleCreateInvoiceSubmit: function () {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var orderSelect = document.getElementById('invoiceOrderSelect');
      var typeSelect = document.getElementById('invoiceTypeSelect');
      var dateInput = document.getElementById('invoiceDateInput');
      var dueInput = document.getElementById('invoiceDueDateInput');
      var bankSelect = document.getElementById('invoiceBankSelect');
      var notesInput = document.getElementById('invoiceNotesInput');

      var orderId = orderSelect ? orderSelect.value : '';
      var order = (db.orders || []).find(function (o) { return o.id === orderId; });

      if (!order) {
        showToast('Pilih PO Pelanggan yang valid terlebih dahulu.');
        return;
      }

      var type = typeSelect ? typeSelect.value : 'Pelunasan Penuh (100%)';
      var invDate = (dateInput ? dateInput.value : '').trim() || new Date().toISOString().split('T')[0];
      var dueDate = (dueInput ? dueInput.value : '').trim() || invDate;
      var bankRef = (bankSelect ? bankSelect.value : 'BCA 521-098-7741');

      var percentage = 1.0;
      if (type === 'Tagihan DP 30%') percentage = 0.3;
      else if (type === 'Termin Bertahap (50%)') percentage = 0.5;

      var invDpp = Math.round((order.dpp || 0) * percentage);
      var invPpn = Math.round(invDpp * 0.11);
      var invTotal = invDpp + invPpn;

      // Generate ID Invoice: INV-YYYYMM-XXXX
      var d = new Date();
      var yyyymm = d.getFullYear() + '' + ((d.getMonth() + 1) < 10 ? '0' + (d.getMonth() + 1) : (d.getMonth() + 1));
      var count = db.invoices.length + 1;
      var newInvId = 'INV-' + yyyymm + '-' + (count < 10 ? '000' + count : (count < 100 ? '00' + count : '0' + count));

      var newInvoice = {
        id: newInvId,
        orderId: order.id,
        clientPoNumber: order.clientPoNumber,
        customerName: order.customerName,
        invoiceDate: invDate,
        dueDate: dueDate,
        billingType: type,
        dpp: invDpp,
        ppn: invPpn,
        total: invTotal,
        paidAmount: 0,
        status: 'Belum Lunas',
        bankRef: bankRef,
        items: JSON.parse(JSON.stringify(order.items || [])),
        notes: (notesInput ? notesInput.value : '').trim() || '-'
      };
      db.invoices.unshift(newInvoice);

      // Update SO Dimensi Penagihan
      if (type === 'Tagihan DP 30%') {
        order.statusPenagihan = 'Tagihan DP Terbit';
      } else if (type === 'Termin Bertahap (50%)') {
        order.statusPenagihan = 'Ditagih Sebagian';
      } else {
        order.statusPenagihan = 'Invoice Terbit';
      }
      order.statusPembayaran = 'Menunggu Pembayaran';

      // Catat ke Arsip
      var arcCount = db.archives.length + 1;
      db.archives.unshift({
        id: 'ARC-' + d.getFullYear() + '-' + (arcCount < 10 ? '00' + arcCount : (arcCount < 100 ? '0' + arcCount : '' + arcCount)),
        docType: 'Invoice Resmi',
        docNumber: newInvId,
        refId: order.id,
        partner: order.customerName,
        date: invDate,
        fileName: 'Invoice-' + newInvId + '.pdf',
        uploadedBy: roleCfg.userName
      });

      addAuditLog(
        'TERBIT_INVOICE',
        newInvId,
        'Menerbitkan ' + type + ' ' + newInvId + ' senilai ' + formatRupiah(invTotal) +
        ' untuk ' + order.customerName + ' (Tujuan: ' + bankRef + ')'
      );

      saveDatabase(db);
      RoleManager.updateSidebarCounters();
      this.renderBillingKPIs();
      if (this.table) this.table.render();

      var modal = document.getElementById('createInvoiceModal');
      if (modal) modal.classList.remove('modal-open');

      showToast('Invoice ' + newInvId + ' berhasil diterbitkan dan siap dikirim ke klien!');
    },

    bindPaymentModal: function () {
      var self = this;
      var modal = document.getElementById('paymentModal');
      var closeBtns = modal ? modal.querySelectorAll('[data-modal-close]') : [];
      var form = document.getElementById('paymentForm');

      closeBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (modal) modal.classList.remove('modal-open');
        });
      });

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var invId = document.getElementById('paymentInvoiceIdHidden').value;
          var payDate = (document.getElementById('paymentDateInput').value || '').trim() || new Date().toISOString().split('T')[0];
          var bankRef = (document.getElementById('paymentBankInput').value || '').trim() || 'BCA Escrow';
          var refTrx = (document.getElementById('paymentRefTrxInput').value || '').trim() || ('TRX-' + Math.floor(100000 + Math.random() * 900000));
          var payAmount = parseFloat(document.getElementById('paymentAmountInput').value) || 0;

          self.handlePaymentSubmit(invId, payDate, bankRef, refTrx, payAmount);
        });
      }
    },

    openPaymentModal: function (invoiceId) {
      var modal = document.getElementById('paymentModal');
      if (!modal) {
        window.location.href = 'billing-payment.html?id=' + encodeURIComponent(invoiceId);
        return;
      }
      var db = window.NPP_ERP_DATA;
      var inv = (db.invoices || []).find(function (i) { return i.id === invoiceId; });
      if (!inv) return;
      var title = document.getElementById('paymentModalTitle');
      var hiddenId = document.getElementById('paymentInvoiceIdHidden');
      var infoBox = document.getElementById('paymentInvoiceInfoBox');
      var amountInput = document.getElementById('paymentAmountInput');
      var dateInput = document.getElementById('paymentDateInput');

      var remaining = Math.max(0, (inv.total || 0) - (inv.paidAmount || 0));

      if (title) title.textContent = 'Pencatatan Pembayaran / Pelunasan — ' + inv.id;
      if (hiddenId) hiddenId.value = inv.id;
      if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];
      if (amountInput) {
        amountInput.value = remaining;
        amountInput.max = remaining;
      }

      if (infoBox) {
        infoBox.innerHTML =
          '<div class="erp-doc-meta-grid" style="grid-template-columns: 1fr; gap: 6px;">' +
          '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Pelanggan:</span><strong class="erp-doc-meta-val">' + escapeHtml(inv.customerName) + '</strong></div>' +
          '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Total Tagihan:</span><strong class="erp-doc-meta-val">' + formatRupiah(inv.total) + '</strong></div>' +
          '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Sudah Dibayar:</span><span class="erp-doc-meta-val">' + formatRupiah(inv.paidAmount || 0) + '</span></div>' +
          '<div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Sisa Pelunasan:</span><strong class="erp-doc-meta-val" style="color:var(--erp-navy); font-size:1rem;">' + formatRupiah(remaining) + '</strong></div>' +
          '</div>';
      }

      if (modal) modal.classList.add('modal-open');
    },

    handlePaymentSubmit: function (invId, payDate, bankRef, refTrx, payAmount) {
      var db = window.NPP_ERP_DATA;
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var inv = (db.invoices || []).find(function (i) { return i.id === invId; });
      if (!inv) return;

      var currentPaid = inv.paidAmount || 0;
      var newPaid = currentPaid + payAmount;
      inv.paidAmount = Math.min(inv.total, newPaid);

      if (inv.paidAmount >= inv.total) {
        inv.status = 'Lunas';
      } else {
        inv.status = 'Dibayar Parsial';
      }

      // Periksa status seluruh invoice untuk SO terkait
      var order = (db.orders || []).find(function (o) { return o.id === inv.orderId; });
      if (order) {
        var allInvoicesForOrder = db.invoices.filter(function (i) { return i.orderId === order.id; });
        var allPaid = allInvoicesForOrder.every(function (i) { return i.status === 'Lunas'; });

        if (allPaid) {
          order.statusPenagihan = 'Lunas';
          order.statusPembayaran = 'Lunas';
          // Jika pengiriman juga sudah selesai (BAST), tandai order selesai penuh!
          if (order.statusPengiriman === 'Terkirim Penuh') {
            order.statusOrder = 'Selesai';
          }
        } else {
          order.statusPenagihan = 'Ditagih Sebagian';
          order.statusPembayaran = 'Dibayar Sebagian';
        }
      }

      addAuditLog(
        'CATAT_PELUNASAN',
        inv.id,
        'Mencatat penerimaan pembayaran ' + formatRupiah(payAmount) + ' untuk ' + inv.id +
        ' via ' + bankRef + ' (Ref Mutasi: ' + refTrx + ') • Status Invoice: ' + inv.status
      );

      saveDatabase(db);
      RoleManager.updateSidebarCounters();
      this.renderBillingKPIs();
      if (this.table) this.table.render();

      var modal = document.getElementById('paymentModal');
      if (modal) modal.classList.remove('modal-open');

      showToast('Penerimaan dana ' + formatRupiah(payAmount) + ' berhasil dibukukan!');
    },

    openInvoicePrintPreview: function (invoiceId) {
      var modal = document.getElementById('modalPreviewInvoice');
      if (!modal) {
        window.location.href = 'billing-print.html?id=' + encodeURIComponent(invoiceId);
        return;
      }
      var db = window.NPP_ERP_DATA;
      var inv = (db.invoices || []).find(function (i) { return i.id === invoiceId; });
      if (!inv) return;

      var container = document.getElementById('previewInvoiceBody');
      if (!modal || !container) return;

      var order = (db.orders || []).find(function (o) { return o.id === inv.orderId; }) || {};
      var customer = (db.customers || []).find(function (c) { return c.id === order.customerId; }) || {};

      var items = inv.items && inv.items.length > 0 ? inv.items : (order.items || []);
      var itemsRows = items.map(function (it, idx) {
        var linePrice = Number(it.price) || 0;
        var lineSub = linePrice * (Number(it.qty) || 0);
        return (
          '<tr>' +
          '<td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td><strong>' + escapeHtml(it.sku) + '</strong></td>' +
          '<td><strong>' + escapeHtml(it.name) + '</strong></td>' +
          '<td style="text-align:center; font-weight:700;">' + it.qty + ' ' + escapeHtml(it.unit || 'Unit') + '</td>' +
          '<td style="text-align:right;">' + formatRupiah(linePrice) + '</td>' +
          '<td style="text-align:right; font-weight:700;">' + formatRupiah(lineSub) + '</td>' +
          '</tr>'
        );
      }).join('');

      container.innerHTML =
        '<div class="erp-official-doc">' +
        '  <div class="erp-doc-header">' +
        '    <div class="erp-doc-brand">' +
        '      <img src="../assets/logo-npp.webp" alt="PT NPP Logo" class="erp-doc-logo" onerror="this.style.display=\'none\'">' +
        '      <div>' +
        '        <div class="erp-doc-company-name">PT NUSANTARA PUNCAK PERKASA</div>' +
        '        <div class="erp-doc-company-info">Solusi Daya Industri B2B Terpadu</div>' +
        '        <div class="erp-doc-company-info">' + escapeHtml(db.meta.address) + ' • NPWP: ' + escapeHtml(db.meta.npwp) + ' • Telp: (021) 8834-9021</div>' +
        '      </div>' +
        '    </div>' +
        '    <div class="erp-doc-title-block">' +
        '      <div class="erp-doc-title">INVOICE PENJUALAN</div>' +
        '      <div class="erp-doc-number">' + escapeHtml(inv.id) + '</div>' +
        '      <div class="cell-subtext">Tanggal Terbit: ' + escapeHtml(inv.invoiceDate) + '</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-meta-grid">' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Ditagihkan Kepada:</span><strong class="erp-doc-meta-val">' + escapeHtml(inv.customerName) + '</strong></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">NPWP Pelanggan:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(customer.npwp || '01.345.678.9-012.000') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Alamat Penagihan:</span><span class="erp-doc-meta-val">' + escapeHtml(customer.address || 'Kawasan Industri') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">PIC Pembelian:</span><span class="erp-doc-meta-val">' + escapeHtml(customer.pic || '-') + '</span></div>' +
        '    </div>' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">No. PO Pelanggan:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(inv.clientPoNumber) + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">No. Referensi SO:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(inv.orderId) + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Syarat Pembayaran:</span><span class="erp-doc-meta-val">' + escapeHtml(customer.paymentTerm || order.paymentTerm || 'NET 30') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Jatuh Tempo:</span><strong class="erp-doc-meta-val" style="color:var(--status-danger-text);">' + escapeHtml(inv.dueDate) + '</strong></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Tipe Tagihan:</span><span class="erp-doc-meta-val">' + escapeHtml(inv.billingType) + '</span></div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-table-wrap">' +
        '    <table class="erp-doc-table">' +
        '      <thead>' +
        '        <tr>' +
        '          <th style="width:40px; text-align:center;">No</th>' +
        '          <th style="width:130px;">Kode SKU</th>' +
        '          <th>Deskripsi Spesifikasi Barang</th>' +
        '          <th style="width:90px; text-align:center;">Kuantitas</th>' +
        '          <th style="width:130px; text-align:right;">Harga Satuan</th>' +
        '          <th style="width:140px; text-align:right;">Subtotal DPP</th>' +
        '        </tr>' +
        '      </thead>' +
        '      <tbody>' + itemsRows + '</tbody>' +
        '    </table>' +
        '  </div>' +
        '  <div class="erp-doc-calc-grid">' +
        '    <div class="erp-doc-calc-box">' +
        '      <div class="erp-doc-calc-row"><span>Dasar Pengenaan Pajak (DPP):</span><strong>' + formatRupiah(inv.dpp) + '</strong></div>' +
        '      <div class="erp-doc-calc-row"><span>Pajak Pertambahan Nilai (PPN 11%):</span><strong>' + formatRupiah(inv.ppn) + '</strong></div>' +
        '      <div class="erp-doc-calc-row-grand"><span>TOTAL TAGIHAN:</span><strong>' + formatRupiah(inv.total) + '</strong></div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-terbilang-box">' +
        '    Terbilang: <strong>## ' + escapeHtml(terbilang(inv.total)) + ' ##</strong>' +
        '  </div>' +
        '  <div class="erp-doc-bank-box">' +
        '    <div class="erp-doc-bank-title">Instruksi Pembayaran Transfer Bank:</div>' +
        '    <div class="erp-doc-bank-list">' +
        '      <div>1. <strong>Bank Central Asia (BCA)</strong> — No. Rekening: <strong>521-098-7741</strong> a/n PT Nusantara Puncak Perkasa (KCU Bekasi)</div>' +
        '      <div>2. <strong>Bank Mandiri</strong> — No. Rekening: <strong>156-00-0988234-5</strong> a/n PT Nusantara Puncak Perkasa (KCP Bekasi Juanda)</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-signatures-2">' +
        '    <div class="erp-signature-box">' +
        '      <div class="erp-signature-role">Diterima &amp; Disetujui Oleh (Pelanggan)</div>' +
        '      <div class="erp-signature-space"></div>' +
        '      <div class="erp-signature-signer">' + escapeHtml(inv.customerName) + '<br><span class="cell-subtext-sm">(Tanda Tangan, Nama Jelas &amp; Cap Perusahaan)</span></div>' +
        '    </div>' +
        '    <div class="erp-signature-box">' +
        '      <div class="erp-signature-role">Hormat Kami, PT Nusantara Puncak Perkasa</div>' +
        '      <div class="erp-signature-space">' +
        '        <div class="erp-doc-digital-stamp">PT NPP<br>FINANCE<br>OFFICIAL</div>' +
        '      </div>' +
        '      <div class="erp-signature-signer">Siti Rahmawati / Ir. Darmawan Putra<br><span class="cell-subtext-sm">Finance &amp; Direktur Operasional</span></div>' +
        '    </div>' +
        '  </div>' +
        '</div>';

      modal.classList.add('modal-open');
    }
  };

  /* ==========================================================================
     15. DEDICATED CRUD PAGE CONTROLLERS (NO-MODAL ARCHITECTURE)
     ========================================================================== */

var OrderCreatePageController = {
    init: function () {
      if (!document.getElementById('erpOrderCreatePage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var custSel = document.getElementById('orderCustomerSelect');
      var poDateInp = document.getElementById('orderPoDate');
      var delivDateInp = document.getElementById('orderTargetDelivery');
      var tbody = document.getElementById('pageOrderItemsTbody');
      var addBtn = document.getElementById('btnPageAddOrderRow');
      var form = document.getElementById('formCreateOrderPage');

      var fileInput = document.getElementById('orderPdfFile');
      var fileCard = document.getElementById('orderFileCard');
      var fileTitle = document.getElementById('orderFileTitle');
      var fileMeta = document.getElementById('orderFileMeta');
      var btnViewFile = document.getElementById('btnViewOrderFile');
      var btnChangeFile = document.getElementById('btnChangeOrderFile');
      var btnRemoveFile = document.getElementById('btnRemoveOrderFile');
      var modal = document.getElementById('orderFileModal');
      var modalTitle = document.getElementById('orderFileModalTitle');
      var modalMeta = document.getElementById('orderFileModalMeta');
      var previewContainer = document.getElementById('orderFilePreviewContainer');
      var btnCloseModal = document.getElementById('btnCloseOrderFileModal');
      var btnDismissModal = document.getElementById('btnDismissOrderFileModal');
      var btnOpenNewTab = document.getElementById('btnOpenNewTabFile');

      var currentFile = null;
      var currentFileUrl = null;

      var formatSize = function (bytes) {
        if (!bytes || bytes === 0) return '0 B';
        var k = 1024;
        var sizes = ['B', 'KB', 'MB', 'GB'];
        var i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
      };

      var closePreviewModal = function () {
        if (modal) modal.classList.remove('modal-open');
      };

      var openPreviewModal = function () {
        if (!currentFile || !modal || !previewContainer) return;
        if (currentFileUrl) {
          try { URL.revokeObjectURL(currentFileUrl); } catch (e) {}
        }
        currentFileUrl = URL.createObjectURL(currentFile);
        if (modalTitle) modalTitle.textContent = 'Pratinjau Berkas PO — ' + currentFile.name;
        if (modalMeta) modalMeta.textContent = (currentFile.type || 'Dokumen') + ' (' + formatSize(currentFile.size) + ')';

        previewContainer.innerHTML = '';
        var isImg = currentFile.type.indexOf('image/') === 0;
        var isPdf = currentFile.type === 'application/pdf' || currentFile.name.toLowerCase().endsWith('.pdf');

        if (isImg) {
          var img = document.createElement('img');
          img.src = currentFileUrl;
          img.className = 'erp-preview-img';
          img.alt = currentFile.name;
          previewContainer.appendChild(img);
        } else if (isPdf) {
          var iframe = document.createElement('iframe');
          iframe.src = currentFileUrl;
          iframe.className = 'erp-preview-frame';
          iframe.title = currentFile.name;
          previewContainer.appendChild(iframe);
        } else {
          var fallback = document.createElement('div');
          fallback.className = 'erp-empty-state';
          fallback.textContent = 'Pratinjau langsung tidak tersedia untuk format berkas ini. Klik tombol "Buka di Tab Baru" di bawah.';
          previewContainer.appendChild(fallback);
        }
        modal.classList.add('modal-open');
      };

      if (fileInput) {
        fileInput.addEventListener('change', function () {
          if (fileInput.files && fileInput.files[0]) {
            currentFile = fileInput.files[0];
            if (fileTitle) fileTitle.textContent = currentFile.name;
            if (fileMeta) {
              var typeStr = currentFile.type.indexOf('image/') === 0 ? 'Berkas Gambar' : (currentFile.name.toLowerCase().endsWith('.pdf') ? 'PDF Document' : 'Dokumen');
              fileMeta.textContent = formatSize(currentFile.size) + ' • ' + typeStr;
            }
            fileInput.style.display = 'none';
            if (fileCard) fileCard.style.display = 'flex';
          }
        });
      }

      if (btnViewFile) {
        btnViewFile.addEventListener('click', openPreviewModal);
      }

      if (btnChangeFile) {
        btnChangeFile.addEventListener('click', function () {
          if (fileInput) fileInput.click();
        });
      }

      if (btnRemoveFile) {
        btnRemoveFile.addEventListener('click', function () {
          showConfirmAlert({
            type: 'danger',
            title: 'Hapus Berkas Scan PO',
            message: 'Apakah Anda yakin ingin menghapus berkas dokumen scan PO yang telah diunggah?',
            confirmText: 'Hapus Berkas',
            confirmClass: 'btn-erp-danger',
            onConfirm: function () {
              if (fileInput) fileInput.value = '';
              currentFile = null;
              if (currentFileUrl) {
                try { URL.revokeObjectURL(currentFileUrl); } catch (e) {}
                currentFileUrl = null;
              }
              if (fileCard) fileCard.style.display = 'none';
              if (fileInput) fileInput.style.display = 'block';
              closePreviewModal();
              showToast('Berkas scan PO telah dihapus.');
            }
          });
        });
      }

      if (btnCloseModal) btnCloseModal.addEventListener('click', closePreviewModal);
      if (btnDismissModal) btnDismissModal.addEventListener('click', closePreviewModal);
      if (modal) {
        modal.addEventListener('click', function (e) {
          if (e.target === modal) closePreviewModal();
        });
      }
      if (btnOpenNewTab) {
        btnOpenNewTab.addEventListener('click', function () {
          if (currentFileUrl) {
            window.open(currentFileUrl, '_blank');
          }
        });
      }
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal && modal.classList.contains('modal-open')) {
          closePreviewModal();
        }
      });

      if (custSel) {
        custSel.innerHTML = '<option value="">-- Pilih Pelanggan B2B --</option>' +
          (db.customers || []).map(function (c) {
            return '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.name) + '</option>';
          }).join('');
      }

      var today = new Date().toISOString().split('T')[0];
      var target = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
      if (poDateInp) poDateInp.value = today;
      if (delivDateInp) delivDateInp.value = target;

      var calcTotals = function () {
        var dpp = 0;
        if (!tbody) return;
        tbody.querySelectorAll('tr').forEach(function (tr) {
          var price = Number(tr.querySelector('.item-price').value) || 0;
          var qty = Number(tr.querySelector('.item-qty').value) || 0;
          var sub = price * qty;
          var subSpan = tr.querySelector('.item-subtotal');
          if (subSpan) subSpan.textContent = formatRupiah(sub);
          dpp += sub;
        });
        var ppn = Math.round(dpp * 0.11);
        var grand = dpp + ppn;
        var dppEl = document.getElementById('pageSummaryDpp');
        var ppnEl = document.getElementById('pageSummaryPpn');
        var grandEl = document.getElementById('pageSummaryGrandTotal');
        if (dppEl) dppEl.textContent = formatRupiah(dpp);
        if (ppnEl) ppnEl.textContent = formatRupiah(ppn);
        if (grandEl) grandEl.textContent = formatRupiah(grand);
      };

      var addRow = function (preSku, preQty) {
        if (!tbody) return;
        var tr = document.createElement('tr');
        var rowIdx = tbody.children.length + 1;
        var skuOptions = '<option value="">-- Pilih SKU --</option>' +
          (db.products || []).map(function (p) {
            var sel = (preSku && p.sku === preSku) ? ' selected' : '';
            return '<option value="' + escapeHtml(p.sku) + '" data-price="' + p.price + '" data-unit="' + (p.unit || 'Unit') + '"' + sel + '>' + escapeHtml(p.sku + ' — ' + p.name) + '</option>';
          }).join('');

        tr.innerHTML =
          '<td class="cell-row-num" data-label="No" style="text-align:center;">' + rowIdx + '</td>' +
          '<td class="cell-row-full" data-label="Pilih Produk / SKU NPP"><select class="erp-select item-sku" required>' + skuOptions + '</select></td>' +
          '<td data-label="Qty"><input type="number" class="erp-input item-qty" min="1" value="' + (preQty || 10) + '" style="text-align:center;" required /></td>' +
          '<td data-label="Satuan" style="text-align:center;"><span class="item-unit">Unit</span></td>' +
          '<td data-label="Harga Satuan B2B"><input type="number" class="erp-input item-price" min="0" value="0" style="text-align:right;" required /></td>' +
          '<td data-label="Subtotal DPP" style="text-align:right; font-weight:600;"><span class="item-subtotal">Rp 0</span></td>' +
          '<td class="cell-row-action" data-label="Aksi" style="text-align:center;"><button type="button" class="btn-erp btn-erp-danger btn-erp-sm btn-del-row" aria-label="Hapus Baris"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></td>';

        var skuSel = tr.querySelector('.item-sku');
        var qtyInp = tr.querySelector('.item-qty');
        var priceInp = tr.querySelector('.item-price');
        var unitSpan = tr.querySelector('.item-unit');
        var delBtn = tr.querySelector('.btn-del-row');

        var updateSku = function () {
          var opt = skuSel.options[skuSel.selectedIndex];
          if (opt && opt.value) {
            var pr = Number(opt.getAttribute('data-price')) || 0;
            priceInp.value = pr;
            unitSpan.textContent = opt.getAttribute('data-unit') || 'Unit';
          }
          calcTotals();
        };

        skuSel.addEventListener('change', updateSku);
        qtyInp.addEventListener('input', calcTotals);
        priceInp.addEventListener('input', calcTotals);
        delBtn.addEventListener('click', function () {
          var allRows = tbody.querySelectorAll('tr');
          if (allRows.length <= 1) {
            showToast('Minimal harus terdapat 1 baris barang dalam pengadaan.');
            return;
          }
          showConfirmAlert({
            type: 'warning',
            title: 'Hapus Baris Barang',
            message: 'Apakah Anda yakin ingin menghapus baris barang ini dari pengadaan?',
            confirmText: 'Hapus Baris',
            confirmClass: 'btn-erp-danger',
            onConfirm: function () {
              tr.remove();
              calcTotals();
              showToast('Baris barang telah dihapus.');
            }
          });
        });

        tbody.appendChild(tr);
        if (preSku) updateSku();
      };

      if (addBtn) {
        addBtn.addEventListener('click', function () { addRow(); });
      }

      if (db.products && db.products.length > 0) {
        addRow(db.products[0].sku, 20);
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var custId = custSel.value;
          var custObj = (db.customers || []).find(function (c) { return c.id === custId; }) || {};
          var clientPo = (document.getElementById('orderClientPoNum').value || '').trim();
          var poDate = poDateInp.value;
          var delivDate = delivDateInp.value;
          var topVal = document.getElementById('orderPaymentTerm').value;
          var notesVal = (document.getElementById('orderNotes').value || '').trim();

          var items = [];
          var dpp = 0;
          var hasShortage = false;

          tbody.querySelectorAll('tr').forEach(function (tr) {
            var skuSel = tr.querySelector('.item-sku');
            var skuVal = skuSel.value;
            var qtyVal = Number(tr.querySelector('.item-qty').value) || 0;
            var priceVal = Number(tr.querySelector('.item-price').value) || 0;
            var prod = (db.products || []).find(function (p) { return p.sku === skuVal; }) || {};
            var lineSub = qtyVal * priceVal;
            dpp += lineSub;

            var inv = (db.inventory || []).find(function (i) { return i.sku === skuVal; });
            var phys = inv ? (inv.fisik !== undefined ? inv.fisik : (inv.physical || 0)) : 0;
            var hld = inv ? (inv.tertahan !== undefined ? inv.tertahan : (inv.held || 0)) : 0;
            var res = inv ? (inv.reservasi !== undefined ? inv.reservasi : (inv.reserved || 0)) : 0;
            var available = inv ? (inv.tersedia !== undefined ? inv.tersedia : Math.max(0, phys - hld - res)) : 0;
            if (available < qtyVal) hasShortage = true;

            if (inv) {
              var reserveQty = Math.min(Math.max(0, available), qtyVal);
              inv.reservasi = res + reserveQty;
              inv.reserved = inv.reservasi;
              inv.layak = Math.max(0, phys - hld);
              inv.tersedia = Math.max(0, inv.layak - inv.reservasi);
            }

            items.push({
              sku: skuVal,
              name: prod.name || skuVal,
              qty: qtyVal,
              unit: prod.unit || 'Unit',
              price: priceVal,
              subtotal: lineSub
            });
          });

          if (items.length === 0) {
            showToast('Harap tambahkan minimal 1 baris item produk.');
            return;
          }

          var ppn = Math.round(dpp * 0.11);
          var grand = dpp + ppn;
          var newId = 'SO-' + new Date().getFullYear() + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(Math.floor(Math.random() * 9000) + 1000);
          var isInstantLunas = String(topVal || '').toLowerCase() === 'lunas';

          var newOrder = {
            id: newId,
            soId: newId,
            customerId: custId,
            customerName: custObj.name || 'Pelanggan B2B',
            clientPoNumber: clientPo,
            poDate: poDate,
            deliveryTarget: delivDate,
            paymentTerm: topVal,
            salesPic: 'Nadia Pramesti (Sales B2B)',
            statusOrder: 'Dikonfirmasi',
            statusApproval: 'Menunggu Persetujuan',
            statusPemenuhan: hasShortage ? 'Menunggu Pengadaan' : 'Stok Direservasi',
            statusPengiriman: 'Belum Dikirim',
            statusPenagihan: isInstantLunas ? 'Lunas' : 'Belum Ditagih',
            statusPembayaran: isInstantLunas ? 'Lunas' : 'Belum Dibayar',
            notes: notesVal,
            poFileName: currentFile ? currentFile.name : null,
            poFileSize: currentFile ? currentFile.size : null,
            hasPoFile: !!currentFile,
            dpp: dpp,
            ppn: ppn,
            total: grand,
            items: items
          };

          db.orders.unshift(newOrder);

          if (isInstantLunas) {
            var invLunasId = 'INV-' + new Date().getFullYear() + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(Math.floor(Math.random() * 9000) + 1000);
            db.invoices = db.invoices || [];
            db.invoices.unshift({
              id: invLunasId,
              orderId: newId,
              clientPoNumber: clientPo,
              customerName: newOrder.customerName,
              invoiceDate: poDate || new Date().toISOString().split('T')[0],
              dueDate: poDate || new Date().toISOString().split('T')[0],
              billingType: 'Pelunasan Langsung (Lunas TOP)',
              dpp: dpp,
              ppn: ppn,
              total: grand,
              paidAmount: grand,
              status: 'Lunas',
              bankRef: 'BCA 521-098-7741',
              items: items
            });
          }

          addAuditLog('SO-CREATE', newId, 'Menerbitkan pesanan pelanggan baru: ' + newId + ' (' + newOrder.customerName + ') senilai ' + formatRupiah(grand) + (isInstantLunas ? ' • TOP: Lunas' : ''));
          saveDatabase(db);
          showToast('Pesanan ' + newId + ' berhasil diterbitkan!' + (isInstantLunas ? ' Status pembayaran otomatis diset Lunas.' : ''));
          setTimeout(function () {
            window.location.href = 'orders.html';
          }, 200);
        });
      }
    }
  };

  var OrderDetailPageController = {
    init: function () {
      if (!document.getElementById('erpOrderDetailPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var params = new URLSearchParams(window.location.search);
      var soId = params.get('id');
      var order = (db.orders || []).find(function (o) { return o.id === soId || o.soId === soId; });

      var heading = document.getElementById('orderDetailHeading');
      var container = document.getElementById('orderDetailContainer');
      if (!order) {
        if (heading) heading.textContent = 'Pesanan Tidak Ditemukan';
        if (container) container.innerHTML = '<div class="erp-form-card"><p>Nomor pesanan tidak valid atau telah dihapus.</p><a href="orders.html" class="btn-erp btn-erp-primary">Kembali ke Daftar PO</a></div>';
        return;
      }

      if (heading) heading.textContent = 'Detail PO Pelanggan: ' + order.id;

      var roleCfg = RoleManager.getCurrentRoleConfig();
      var canApproveNow = roleCfg.canApprove && order.statusApproval === 'Menunggu Persetujuan';
      var paymentStat = derivePaymentStatus(order);

      var itemsRows = (order.items || []).map(function (it, idx) {
        var priceVal = roleCfg.canViewPrice ? formatMoneyRBAC(it.price, false) : 'TERLINDUNGI (GUDANG)';
        var subVal = roleCfg.canViewPrice ? formatMoneyRBAC(it.subtotal, false) : 'TERLINDUNGI (GUDANG)';
        return (
          '<tr>' +
          '<td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td><strong>' + escapeHtml(it.sku) + '</strong></td>' +
          '<td>' + escapeHtml(it.name) + '</td>' +
          '<td style="text-align:center; font-weight:600;">' + it.qty + '</td>' +
          '<td style="text-align:center;">' + escapeHtml(it.unit || 'Unit') + '</td>' +
          '<td style="text-align:right;">' + priceVal + '</td>' +
          '<td style="text-align:right; font-weight:700;">' + subVal + '</td>' +
          '</tr>'
        );
      }).join('');

      container.innerHTML =
        '<div class="erp-status-progress-track">' +
        '  <div class="erp-status-progress-card"><span class="erp-status-progress-dim">1. Persetujuan</span><div>' + renderStatusBadge(order.statusApproval) + '</div></div>' +
        '  <div class="erp-status-progress-card"><span class="erp-status-progress-dim">2. Pemenuhan Stok</span><div>' + renderStatusBadge(order.statusPemenuhan) + '</div></div>' +
        '  <div class="erp-status-progress-card"><span class="erp-status-progress-dim">3. Pengiriman</span><div>' + renderStatusBadge(order.statusPengiriman) + '</div></div>' +
        '  <div class="erp-status-progress-card col-financial"><span class="erp-status-progress-dim">4. Penagihan</span><div>' + renderStatusBadge(order.statusPenagihan) + '</div></div>' +
        '  <div class="erp-status-progress-card col-financial"><span class="erp-status-progress-dim">5. Pembayaran</span><div>' + renderStatusBadge(paymentStat) + '</div></div>' +
        '</div>' +

        '<div class="erp-form-card">' +
        '  <div class="erp-detail-grid">' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Nama Pelanggan B2B</span><span class="erp-detail-val">' + escapeHtml(order.customerName) + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">No. PO Klien Eksternal</span><span class="erp-detail-val cell-code">' + escapeHtml(order.clientPoNumber) + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Tanggal PO</span><span class="erp-detail-val">' + escapeHtml(order.poDate || order.orderDate || '-') + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Target Tanggal Kirim</span><span class="erp-detail-val">' + escapeHtml(order.deliveryTarget || order.targetDate || '-') + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Syarat Pembayaran</span><span class="erp-detail-val">' + escapeHtml(order.paymentTerm || 'Net 30') + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">PIC Sales Penanggung Jawab</span><span class="erp-detail-val">' + escapeHtml(order.salesPic || '-') + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Berkas Scan PO</span><span class="erp-detail-val">' + (order.poFileName ? ('<span class="badge-status badge-info">' + escapeHtml(order.poFileName) + '</span>') : '<span class="badge-status badge-neutral">Belum Dilampirkan</span>') + '</span></div>' +
        '  </div>' +
        '  <div class="erp-form-group erp-form-group-full">' +
        '    <span class="erp-detail-label">Catatan Pengiriman / Instruksi Khusus:</span>' +
        '    <p class="modal-notes-text">' + escapeHtml(order.notes || 'Tidak ada catatan tambahan.') + '</p>' +
        '  </div>' +
        '</div>' +

        '<div class="erp-form-card">' +
        '  <div class="erp-table-wrap">' +
        '    <table class="erp-table">' +
        '      <thead>' +
        '        <tr>' +
        '          <th style="width:40px; text-align:center;">#</th>' +
        '          <th style="width:140px;">Kode SKU</th>' +
        '          <th>Deskripsi Nama Produk</th>' +
        '          <th style="width:80px; text-align:center;">Qty</th>' +
        '          <th style="width:80px; text-align:center;">Satuan</th>' +
        '          <th style="width:160px; text-align:right;">Harga Satuan</th>' +
        '          <th style="width:170px; text-align:right;">Subtotal</th>' +
        '        </tr>' +
        '      </thead>' +
        '      <tbody>' + itemsRows + '</tbody>' +
        '    </table>' +
        '  </div>' +
        '</div>' +

        '<div class="erp-form-card">' +
        '  <div class="erp-detail-grid">' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Dasar Pengenaan Pajak (DPP)</span><span class="erp-detail-val">' + formatMoneyRBAC(order.dpp, false) + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">PPN 11%</span><span class="erp-detail-val">' + formatMoneyRBAC(order.ppn, false) + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Total Tagihan Pesanan</span><span class="erp-detail-val-highlight">' + formatMoneyRBAC(order.total, false) + '</span></div>' +
        '  </div>' +
        '  <div class="erp-form-actions-bar">' +
        '    <a href="orders.html" class="btn-erp btn-erp-secondary"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"/></svg><span>Kembali</span></a>' +
        (canApproveNow ?
          '    <button type="button" class="btn-erp btn-erp-danger" id="btnPageRejectOrder">Tolak PO Ini</button>' +
          '    <button type="button" class="btn-erp btn-erp-success" id="btnPageApproveOrder">Setujui PO Pelanggan</button>'
          : '') +
        '  </div>' +
        '</div>';

      var btnApprove = document.getElementById('btnPageApproveOrder');
      var btnReject = document.getElementById('btnPageRejectOrder');
      if (btnApprove) {
        btnApprove.addEventListener('click', function () {
          showConfirmAlert({
            type: 'success',
            title: 'Setujui PO Pelanggan ' + order.id,
            message: 'Otorisasi pesanan ' + order.customerName + ' dengan nilai ' + formatMoneyRBAC(order.total, false) + '? Pesanan akan dilanjutkan ke pemrosesan gudang.',
            confirmText: 'Setujui PO',
            confirmClass: 'btn-erp-success',
            onConfirm: function () {
              order.statusApproval = 'Disetujui';
              order.statusOrder = 'Diproses';
              if (order.statusPemenuhan === 'Stok Direservasi') {
                order.statusPengiriman = 'Siap Kirim Gudang';
              }
              addAuditLog('SO-APPROVE', order.id, 'Menyetujui PO ' + order.id + ' (' + order.customerName + ')');
              saveDatabase(db);
              RoleManager.updateSidebarCounters();
              showToast('PO ' + order.id + ' berhasil disetujui!');
              OrderDetailPageController.init();
            }
          });
        });
      }
      if (btnReject) {
        btnReject.addEventListener('click', function () {
          showConfirmAlert({
            type: 'danger',
            title: 'Tolak PO Pelanggan ' + order.id,
            message: 'Apakah Anda yakin ingin menolak pengajuan pesanan ' + order.customerName + '? Status pesanan akan ditangguhkan.',
            confirmText: 'Tolak PO',
            confirmClass: 'btn-erp-danger',
            onConfirm: function () {
              order.statusApproval = 'Ditolak';
              order.statusOrder = 'Ditangguhkan';
              addAuditLog('SO-REJECT', order.id, 'Menolak PO ' + order.id + ' (' + order.customerName + ')');
              saveDatabase(db);
              RoleManager.updateSidebarCounters();
              showToast('PO ' + order.id + ' telah ditolak.');
              OrderDetailPageController.init();
            }
          });
        });
      }
    }
  };

  var MasterCustomerCreatePageController = {
    init: function () {
      var form = document.getElementById('formCreateCustomerPage');
      if (!form) return;
      var db = window.NPP_ERP_DATA;

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var newId = 'CUST-' + String(Math.floor(Math.random() * 9000) + 1000);
        var newCust = {
          id: newId,
          name: document.getElementById('inpCustName').value.trim(),
          pic: document.getElementById('inpCustPic').value.trim(),
          phone: document.getElementById('inpCustPhone').value.trim(),
          email: document.getElementById('inpCustEmail').value.trim(),
          npwp: document.getElementById('inpCustNpwp').value.trim() || '01.000.000.0-000.000',
          paymentTerm: document.getElementById('inpCustTop').value,
          address: document.getElementById('inpCustAddress').value.trim()
        };

        db.customers = db.customers || [];
        db.customers.unshift(newCust);
        addAuditLog('MASTER-CUSTOMER', newId, 'Menambah master pelanggan baru: ' + newCust.name);
        saveDatabase(db);
        showToast('Pelanggan ' + newCust.name + ' berhasil ditambahkan!');
        setTimeout(function () {
          window.location.href = 'master-data.html#customers';
        }, 200);
      });
    }
  };

  var MasterSupplierCreatePageController = {
    init: function () {
      var form = document.getElementById('formCreateSupplierPage');
      if (!form) return;
      var db = window.NPP_ERP_DATA;

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var newId = 'SUP-' + String(Math.floor(Math.random() * 9000) + 1000);
        var newSup = {
          id: newId,
          name: document.getElementById('inpSuppName').value.trim(),
          brand: document.getElementById('inpSuppBrand').value.trim(),
          origin: document.getElementById('inpSuppOrigin').value.trim(),
          pic: document.getElementById('inpSuppPic').value.trim(),
          phone: document.getElementById('inpSuppPhone').value.trim(),
          email: document.getElementById('inpSuppEmail').value.trim(),
          leadTime: parseInt(document.getElementById('inpSuppLead').value, 10) || 14,
          bankAccount: document.getElementById('inpSuppBank').value.trim() || 'Bank Escrow Transfer'
        };

        db.suppliers = db.suppliers || [];
        db.suppliers.unshift(newSup);
        addAuditLog('MASTER-SUPPLIER', newId, 'Menambah master supplier baru: ' + newSup.name);
        saveDatabase(db);
        showToast('Supplier ' + newSup.name + ' berhasil ditambahkan!');
        setTimeout(function () {
          window.location.href = 'master-data.html#suppliers';
        }, 200);
      });
    }
  };

  var MasterProductCreatePageController = {
    init: function () {
      var form = document.getElementById('formCreateProductPage');
      if (!form) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;

      var catSel = document.getElementById('inpProdCategory');
      var subCatSel = document.getElementById('inpProdSubCategory');
      var rackSel = document.getElementById('inpProdRack');

      var populateSubCats = function (catName) {
        if (!subCatSel) return;
        var found = (db.categories || []).find(function (c) { return c.name === catName; });
        var subs = (found && found.subCategories && found.subCategories.length) ? found.subCategories : ['Standar Industri'];
        subCatSel.innerHTML = subs.map(function (s) {
          return '<option value="' + escapeHtml(s) + '">' + escapeHtml(s) + '</option>';
        }).join('');
      };

      if (catSel) {
        catSel.innerHTML = (db.categories || []).map(function (c) {
          return '<option value="' + escapeHtml(c.name) + '">' + escapeHtml(c.name) + '</option>';
        }).join('');
        populateSubCats(catSel.value);
        catSel.addEventListener('change', function () {
          populateSubCats(catSel.value);
        });
      }

      if (rackSel) {
        var rackList = db.racks || db.warehouseRacks || [];
        rackSel.innerHTML = rackList.map(function (r) {
          return '<option value="' + escapeHtml(r.code) + '">' + escapeHtml(r.code + ' (' + r.zone + ')') + '</option>';
        }).join('');
      }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var sku = document.getElementById('inpProdSku').value.trim().toUpperCase();
        var name = document.getElementById('inpProdName').value.trim();
        var cat = catSel ? catSel.value : 'Battery';
        var subCat = subCatSel ? subCatSel.value : '-';
        var unit = document.getElementById('inpProdUnit').value;
        var rack = document.getElementById('inpProdRack').value;
        var warrantyMonths = parseInt((document.getElementById('inpProdWarrantyMonths') || {}).value, 10) || 12;
        var volt = parseFloat((document.getElementById('inpProdVolt') || {}).value) || 0;
        var ah = parseFloat((document.getElementById('inpProdAh') || {}).value) || 0;
        var kva = parseFloat((document.getElementById('inpProdKva') || {}).value) || 0;
        var dimP = parseInt((document.getElementById('inpProdDimP') || {}).value, 10) || 0;
        var dimL = parseInt((document.getElementById('inpProdDimL') || {}).value, 10) || 0;
        var dimT = parseInt((document.getElementById('inpProdDimT') || {}).value, 10) || 0;
        var minStock = parseInt(document.getElementById('inpProdMinStock').value, 10) || 0;
        var initStock = parseInt(document.getElementById('inpProdInitialStock').value, 10) || 0;
        var price = parseInt(document.getElementById('inpProdPriceB2B').value, 10) || 0;
        var cost = parseInt(document.getElementById('inpProdCost').value, 10) || 0;
        var isWeb = document.getElementById('inpProdWebSync').value === 'true';

        db.inventory = db.inventory || [];
        db.inventory.unshift({
          sku: sku,
          name: name,
          category: cat,
          subCategory: subCat,
          brand: document.getElementById('inpProdBrand').value,
          unit: unit,
          voltageVolt: volt,
          capacityAh: ah,
          powerKva: kva,
          dimLength: dimP,
          dimWidth: dimL,
          dimHeight: dimT,
          warrantyMonths: warrantyMonths,
          yearBatchCode: new Date().getFullYear() + '-B01',
          sellPrice: price,
          price: price,
          hpp: cost,
          cost: cost,
          rack: rack,
          location: rack,
          fisik: initStock,
          tertahan: 0,
          layak: initStock,
          reservasi: 0,
          tersedia: initStock,
          minStok: minStock,
          minStock: minStock,
          webPublished: isWeb ? 'Tayang di Katalog' : 'Internal ERP',
          status: initStock === 0 ? 'Habis' : (initStock <= minStock ? 'Kritis' : 'Normal'),
          physical: initStock,
          held: 0,
          reserved: 0
        });

        ensureDataSchema(db);
        addAuditLog('MASTER-PRODUCT', sku, 'Menambah master SKU produk: ' + sku + ' (' + cat + ' / ' + subCat + ', ' + volt + 'V ' + ah + 'Ah ' + kva + 'KVA)');
        saveDatabase(db);
        showToast('SKU Produk ' + sku + ' berhasil ditambahkan!');
        setTimeout(function () {
          window.location.href = 'master-data.html#products';
        }, 200);
      });
    }
  };

  var MasterRackCreatePageController = {
    init: function () {
      var form = document.getElementById('formCreateRackPage');
      if (!form) return;
      var db = window.NPP_ERP_DATA;

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var code = document.getElementById('inpRackCode').value.trim().toUpperCase();
        var zone = document.getElementById('inpRackZone').value;
        var type = document.getElementById('inpRackType').value;
        var cap = parseInt(document.getElementById('inpRackCap').value, 10) || 1000;
        var status = document.getElementById('inpRackStatus').value;

        var newRack = {
          code: code,
          zone: zone,
          type: type,
          capacity: cap,
          used: 0,
          status: status
        };

        db.racks = db.racks || [];
        db.racks.unshift(newRack);
        db.warehouseRacks = db.racks;
        addAuditLog('MASTER-RACK', code, 'Menambah lokasi rak gudang baru: ' + code);
        saveDatabase(db);
        showToast('Lokasi Rak ' + code + ' berhasil ditambahkan!');
        setTimeout(function () {
          window.location.href = 'master-data.html#racks';
        }, 200);
      });
    }
  };

  var ProcurementCreatePageController = {
    init: function () {
      if (!document.getElementById('erpProcurementCreatePage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var suppSel = document.getElementById('poSuppSupplierSelect');
      var orderRefSel = document.getElementById('poSuppOrderRefSelect');
      var etaInp = document.getElementById('poSuppEtaDate');
      var tbody = document.getElementById('pagePoSupplierItemsTbody');
      var addBtn = document.getElementById('btnPageAddPoSupplierRow');
      var form = document.getElementById('formCreatePoSupplierPage');

      if (suppSel) {
        suppSel.innerHTML = '<option value="">-- Pilih Supplier / Prinsipal --</option>' +
          (db.suppliers || []).map(function (s) {
            return '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.name + ' (' + s.origin + ')') + '</option>';
          }).join('');
      }

      if (orderRefSel) {
        orderRefSel.innerHTML = '<option value="">-- Pengadaan Stok Bebas (Buffer Stock Gudang) --</option>' +
          (db.orders || []).filter(function (o) { return o.statusPemenuhan === 'Menunggu Pengadaan'; }).map(function (o) {
            return '<option value="' + escapeHtml(o.id) + '">' + escapeHtml(o.id + ' — ' + o.customerName) + '</option>';
          }).join('');
      }

      var etaDefault = new Date(Date.now() + 21 * 86400000).toISOString().split('T')[0];
      if (etaInp) etaInp.value = etaDefault;

      var calcTotals = function () {
        var total = 0;
        if (!tbody) return;
        tbody.querySelectorAll('tr').forEach(function (tr) {
          var price = Number(tr.querySelector('.po-cost').value) || 0;
          var qty = Number(tr.querySelector('.po-qty').value) || 0;
          var sub = price * qty;
          var subSpan = tr.querySelector('.po-subtotal');
          if (subSpan) subSpan.textContent = formatRupiah(sub);
          total += sub;
        });
        var grandEl = document.getElementById('pagePoSupplierGrandTotal');
        if (grandEl) grandEl.textContent = formatRupiah(total);
      };

      var addRow = function (preSku, preQty) {
        if (!tbody) return;
        var tr = document.createElement('tr');
        var rowIdx = tbody.children.length + 1;
        var skuOptions = '<option value="">-- Pilih SKU --</option>' +
          (db.products || []).map(function (p) {
            var sel = (preSku && p.sku === preSku) ? ' selected' : '';
            return '<option value="' + escapeHtml(p.sku) + '" data-cost="' + (p.cost || Math.round(p.price * 0.75)) + '" data-unit="' + (p.unit || 'Unit') + '"' + sel + '>' + escapeHtml(p.sku + ' — ' + p.name) + '</option>';
          }).join('');

        tr.innerHTML =
          '<td class="cell-row-num" data-label="No" style="text-align:center;">' + rowIdx + '</td>' +
          '<td class="cell-row-full" data-label="Pilih SKU Produk NPP"><select class="erp-select po-sku" required>' + skuOptions + '</select></td>' +
          '<td data-label="Qty Order"><input type="number" class="erp-input po-qty" min="1" value="' + (preQty || 50) + '" style="text-align:center;" required /></td>' +
          '<td data-label="Satuan" style="text-align:center;"><span class="po-unit">Unit</span></td>' +
          '<td data-label="HPP Satuan"><input type="number" class="erp-input po-cost" min="0" value="0" style="text-align:right;" required /></td>' +
          '<td data-label="Subtotal Pembelian" style="text-align:right; font-weight:600;"><span class="po-subtotal">Rp 0</span></td>' +
          '<td class="cell-row-action" data-label="Aksi" style="text-align:center;"><button type="button" class="btn-erp btn-erp-danger btn-erp-sm btn-del-row" aria-label="Hapus Baris"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></td>';

        var skuSel = tr.querySelector('.po-sku');
        var qtyInp = tr.querySelector('.po-qty');
        var costInp = tr.querySelector('.po-cost');
        var unitSpan = tr.querySelector('.po-unit');
        var delBtn = tr.querySelector('.btn-del-row');

        var updateSku = function () {
          var opt = skuSel.options[skuSel.selectedIndex];
          if (opt && opt.value) {
            var cst = Number(opt.getAttribute('data-cost')) || 0;
            costInp.value = cst;
            unitSpan.textContent = opt.getAttribute('data-unit') || 'Unit';
          }
          calcTotals();
        };

        skuSel.addEventListener('change', updateSku);
        qtyInp.addEventListener('input', calcTotals);
        costInp.addEventListener('input', calcTotals);
        delBtn.addEventListener('click', function () {
          var allRows = tbody.querySelectorAll('tr');
          if (allRows.length <= 1) {
            showToast('Minimal harus terdapat 1 baris barang dalam pengadaan.');
            return;
          }
          showConfirmAlert({
            type: 'warning',
            title: 'Hapus Baris Barang',
            message: 'Apakah Anda yakin ingin menghapus baris barang ini dari pengadaan?',
            confirmText: 'Hapus Baris',
            confirmClass: 'btn-erp-danger',
            onConfirm: function () {
              tr.remove();
              calcTotals();
              showToast('Baris barang telah dihapus.');
            }
          });
        });

        tbody.appendChild(tr);
        if (preSku) updateSku();
      };

      if (addBtn) {
        addBtn.addEventListener('click', function () { addRow(); });
      }

      if (db.products && db.products.length > 0) {
        addRow(db.products[0].sku, 50);
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var suppId = suppSel.value;
          var suppObj = (db.suppliers || []).find(function (s) { return s.id === suppId; }) || {};
          var orderRef = orderRefSel ? orderRefSel.value : '';
          var etaDate = etaInp.value;
          var topVal = document.getElementById('poSuppPaymentTerm').value;
          var notesVal = (document.getElementById('poSuppNotes').value || '').trim();

          var items = [];
          var total = 0;

          tbody.querySelectorAll('tr').forEach(function (tr) {
            var skuSel = tr.querySelector('.po-sku');
            var skuVal = skuSel.value;
            var qtyVal = Number(tr.querySelector('.po-qty').value) || 0;
            var costVal = Number(tr.querySelector('.po-cost').value) || 0;
            var prod = (db.products || []).find(function (p) { return p.sku === skuVal; }) || {};
            var lineSub = qtyVal * costVal;
            total += lineSub;

            items.push({
              sku: skuVal,
              name: prod.name || skuVal,
              qty: qtyVal,
              unit: prod.unit || 'Unit',
              cost: costVal,
              subtotal: lineSub
            });
          });

          if (items.length === 0) {
            showToast('Harap tambahkan minimal 1 baris SKU.');
            return;
          }

          var newId = 'PO-' + new Date().getFullYear() + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(Math.floor(Math.random() * 9000) + 1000);

          var newPo = {
            id: newId,
            poId: newId,
            supplierId: suppId,
            supplierName: suppObj.name || 'Prinsipal Pabrik',
            refSoId: orderRef || 'BUFFER-STOCK',
            refOrderId: orderRef,
            poDate: new Date().toISOString().split('T')[0],
            orderDate: new Date().toISOString().split('T')[0],
            eta: etaDate,
            etaDate: etaDate,
            paymentTerm: topVal,
            status: 'Diajukan',
            statusApproval: 'Menunggu Persetujuan',
            statusPenerimaan: 'Dalam Perjalanan',
            totalHpp: total,
            total: total,
            items: items,
            notes: notesVal
          };

          db.procurements = db.procurements || [];
          db.procurements.unshift(newPo);
          db.supplierPurchaseOrders = db.procurements;
          addAuditLog('PO-SUPPLIER-CREATE', newId, 'Menerbitkan PO Supplier baru: ' + newId + ' (' + newPo.supplierName + ') senilai ' + formatRupiah(total));
          saveDatabase(db);
          showToast('PO Supplier ' + newId + ' berhasil diajukan!');
          setTimeout(function () {
            window.location.href = 'procurement.html';
          }, 200);
        });
      }
    }
  };

  var ProcurementDetailPageController = {
    init: function () {
      if (!document.getElementById('erpProcurementDetailPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var params = new URLSearchParams(window.location.search);
      var poId = params.get('id');
      var poList = db.procurements || db.supplierPurchaseOrders || [];
      var po = poList.find(function (p) { return p.id === poId || p.poId === poId; });

      var heading = document.getElementById('poDetailHeading');
      var container = document.getElementById('procurementDetailContainer');
      if (!po) {
        if (heading) heading.textContent = 'PO Supplier Tidak Ditemukan';
        if (container) container.innerHTML = '<div class="erp-form-card"><p>Nomor PO supplier tidak valid atau telah dihapus.</p><a href="procurement.html" class="btn-erp btn-erp-primary">Kembali ke Pengadaan</a></div>';
        return;
      }

      var poCode = po.id || po.poId;
      if (heading) heading.textContent = 'Detail PO Supplier: ' + poCode;

      var roleCfg = RoleManager.getCurrentRoleConfig();
      var canApproveNow = roleCfg.canApprove && (po.statusApproval === 'Menunggu Persetujuan' || po.status === 'Diajukan' || po.status === 'Menunggu Approval');
      var poTotal = po.total !== undefined ? po.total : (po.totalHpp || 0);

      var itemsRows = (po.items || []).map(function (it, idx) {
        var unitCost = it.cost !== undefined ? it.cost : (it.hpp || 0);
        var lineSub = it.subtotal !== undefined ? it.subtotal : (it.qty * unitCost);
        return (
          '<tr>' +
          '<td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td><strong>' + escapeHtml(it.sku) + '</strong></td>' +
          '<td>' + escapeHtml(it.name) + '</td>' +
          '<td style="text-align:center; font-weight:600;">' + it.qty + '</td>' +
          '<td style="text-align:center;">' + escapeHtml(it.unit || 'Unit') + '</td>' +
          '<td style="text-align:right;">' + (roleCfg.canViewHPP ? formatRupiah(unitCost) : 'TERLINDUNGI') + '</td>' +
          '<td style="text-align:right; font-weight:700;">' + (roleCfg.canViewHPP ? formatRupiah(lineSub) : 'TERLINDUNGI') + '</td>' +
          '</tr>'
        );
      }).join('');

      container.innerHTML =
        '<div class="erp-status-progress-track">' +
        '  <div class="erp-status-progress-card"><span class="erp-status-progress-dim">Status Dokumen</span><div>' + renderStatusBadge(po.status || 'Diajukan') + '</div></div>' +
        '  <div class="erp-status-progress-card"><span class="erp-status-progress-dim">Status Persetujuan</span><div>' + renderStatusBadge(po.statusApproval || 'Menunggu Persetujuan') + '</div></div>' +
        '  <div class="erp-status-progress-card"><span class="erp-status-progress-dim">Status Logistik</span><div>' + renderStatusBadge(po.statusPenerimaan || 'Dalam Perjalanan') + '</div></div>' +
        '</div>' +

        '<div class="erp-form-card">' +
        '  <div class="erp-detail-grid">' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Supplier / Prinsipal</span><span class="erp-detail-val">' + escapeHtml(po.supplierName) + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Tautkan ke SO Pelanggan</span><span class="erp-detail-val cell-code">' + escapeHtml(po.refOrderId || po.refSoId || 'Buffer Stock Bebas') + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Tanggal Order</span><span class="erp-detail-val">' + escapeHtml(po.orderDate || po.poDate || '-') + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Estimasi Tiba (ETA)</span><span class="erp-detail-val">' + escapeHtml(po.etaDate || po.eta || '-') + '</span></div>' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Syarat Pembayaran</span><span class="erp-detail-val">' + escapeHtml(po.paymentTerm || 'T/T') + '</span></div>' +
        '  </div>' +
        '  <div class="erp-form-group erp-form-group-full">' +
        '    <span class="erp-detail-label">Catatan Pengadaan / Packing:</span>' +
        '    <p class="modal-notes-text">' + escapeHtml(po.notes || 'Standar container ekspor pallet kayu dilapisi plastik kedap air.') + '</p>' +
        '  </div>' +
        '</div>' +

        '<div class="erp-form-card">' +
        '  <div class="erp-table-wrap">' +
        '    <table class="erp-table">' +
        '      <thead>' +
        '        <tr>' +
        '          <th style="width:40px; text-align:center;">#</th>' +
        '          <th style="width:140px;">Kode SKU</th>' +
        '          <th>Deskripsi Nama Produk</th>' +
        '          <th style="width:80px; text-align:center;">Qty</th>' +
        '          <th style="width:80px; text-align:center;">Satuan</th>' +
        '          <th style="width:160px; text-align:right;">HPP Beli</th>' +
        '          <th style="width:170px; text-align:right;">Subtotal Beli</th>' +
        '        </tr>' +
        '      </thead>' +
        '      <tbody>' + itemsRows + '</tbody>' +
        '    </table>' +
        '  </div>' +
        '</div>' +

        '<div class="erp-form-card">' +
        '  <div class="erp-detail-grid">' +
        '    <div class="erp-detail-item"><span class="erp-detail-label">Total Nilai Pembelian HPP</span><span class="erp-detail-val-highlight">' + (roleCfg.canViewHPP ? formatRupiah(poTotal) : 'TERLINDUNGI') + '</span></div>' +
        '  </div>' +
        '  <div class="erp-form-actions-bar">' +
        '    <a href="procurement.html" class="btn-erp btn-erp-secondary"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"/></svg><span>Kembali</span></a>' +
        (canApproveNow ?
          '    <button type="button" class="btn-erp btn-erp-danger" id="btnPageRejectPo">Tolak PO Supplier</button>' +
          '    <button type="button" class="btn-erp btn-erp-success" id="btnPageApprovePo">Setujui PO Supplier</button>'
          : '') +
        '  </div>' +
        '</div>';

      var btnApprove = document.getElementById('btnPageApprovePo');
      var btnReject = document.getElementById('btnPageRejectPo');
      if (btnApprove) {
        btnApprove.addEventListener('click', function () {
          showConfirmAlert({
            type: 'success',
            title: 'Setujui PO Supplier ' + po.id,
            message: 'Otorisasi PO Supplier ' + po.supplierName + ' senilai ' + (roleCfg.canViewHPP ? formatRupiah(po.total) : 'HPP') + '? Pengadaan akan disetujui untuk pemenuhan pemasok.',
            confirmText: 'Setujui PO',
            confirmClass: 'btn-erp-success',
            onConfirm: function () {
              po.statusApproval = 'Disetujui';
              po.status = 'Disetujui';
              addAuditLog('PO-SUPPLIER-APPROVE', po.id, 'Menyetujui PO Supplier ' + po.id + ' (' + po.supplierName + ')');
              saveDatabase(db);
              showToast('PO Supplier ' + po.id + ' berhasil disetujui!');
              ProcurementDetailPageController.init();
            }
          });
        });
      }
      if (btnReject) {
        btnReject.addEventListener('click', function () {
          showConfirmAlert({
            type: 'danger',
            title: 'Tolak PO Supplier ' + po.id,
            message: 'Apakah Anda yakin ingin menolak PO Supplier ' + po.id + ' (' + po.supplierName + ')? Status pengadaan akan ditangguhkan.',
            confirmText: 'Tolak PO',
            confirmClass: 'btn-erp-danger',
            onConfirm: function () {
              po.statusApproval = 'Ditolak';
              po.status = 'Ditolak';
              addAuditLog('PO-SUPPLIER-REJECT', po.id, 'Menolak PO Supplier ' + po.id + ' (' + po.supplierName + ')');
              saveDatabase(db);
              showToast('PO Supplier ' + po.id + ' telah ditolak.');
              ProcurementDetailPageController.init();
            }
          });
        });
      }
    }
  };

  var InventoryGrCreatePageController = {
    init: function () {
      if (!document.getElementById('erpInventoryGrCreatePage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var poSel = document.getElementById('grSupplierPoSelect');
      var dateInp = document.getElementById('grDate');
      var tbody = document.getElementById('pageGrItemsTbody');
      var form = document.getElementById('formCreateGrPage');

      if (dateInp) dateInp.value = new Date().toISOString().split('T')[0];

      var poList = db.procurements || db.supplierPurchaseOrders || [];

      if (poSel) {
        poSel.innerHTML = '<option value="">-- Pilih Dokumen PO Supplier Aktif --</option>' +
          poList.map(function (p) {
            var pid = p.id || p.poId;
            return '<option value="' + escapeHtml(pid) + '">' + escapeHtml(pid + ' — ' + p.supplierName + ' (' + (p.items || []).length + ' SKU)') + '</option>';
          }).join('');

        poSel.addEventListener('change', function () {
          var poId = poSel.value;
          var po = poList.find(function (p) { return (p.id || p.poId) === poId; });
          if (!tbody) return;
          if (!po || !po.items || po.items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:16px;">Silakan pilih PO Supplier terlebih dahulu.</td></tr>';
            return;
          }

          var rackList = db.racks || db.warehouseRacks || [];
          var rackOptions = rackList.map(function (r) {
            return '<option value="' + escapeHtml(r.code) + '">' + escapeHtml(r.code) + '</option>';
          }).join('');

          tbody.innerHTML = po.items.map(function (it, idx) {
            return (
              '<tr>' +
              '<td class="cell-row-num" data-label="No" style="text-align:center;">' + (idx + 1) + '</td>' +
              '<td class="cell-row-full" data-label="Deskripsi SKU Barang"><strong class="gr-sku">' + escapeHtml(it.sku) + '</strong><br><span class="cell-subtext">' + escapeHtml(it.name) + '</span></td>' +
              '<td data-label="Qty Dipesan" style="text-align:center; font-weight:600;">' + it.qty + ' ' + escapeHtml(it.unit || 'Unit') + '</td>' +
              '<td data-label="Kondisi Baik - Lolos QC"><input type="number" class="erp-input gr-qty-passed" min="0" max="' + it.qty + '" value="' + it.qty + '" style="text-align:center;" required /></td>' +
              '<td data-label="Karantina / Rusak"><input type="number" class="erp-input gr-qty-hold" min="0" max="' + it.qty + '" value="0" style="text-align:center;" required /></td>' +
              '<td data-label="Alokasi Rak / Bin"><select class="erp-select gr-rack">' + rackOptions + '</select></td>' +
              '</tr>'
            );
          }).join('');
        });

        // Trigger change if there is any PO
        if (poList.length > 0) {
          poSel.value = poList[0].id || poList[0].poId;
          poSel.dispatchEvent(new Event('change'));
        }
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var poId = poSel.value;
          var po = poList.find(function (p) { return (p.id || p.poId) === poId; });
          if (!po) {
            showToast('Pilih PO Supplier yang valid.');
            return;
          }

          var grId = 'GR-' + new Date().getFullYear() + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(Math.floor(Math.random() * 9000) + 1000);
          var grDate = dateInp.value;
          var docRef = (document.getElementById('grDeliveryDocNum').value || '').trim();
          var inspector = (document.getElementById('grInspector').value || '').trim();
          var notes = (document.getElementById('grQcNotes').value || '').trim();

          tbody.querySelectorAll('tr').forEach(function (tr) {
            var skuEl = tr.querySelector('.gr-sku');
            if (!skuEl) return;
            var sku = skuEl.textContent.trim();
            var passed = parseInt(tr.querySelector('.gr-qty-passed').value, 10) || 0;
            var hold = parseInt(tr.querySelector('.gr-qty-hold').value, 10) || 0;
            var rack = tr.querySelector('.gr-rack').value;

            var inv = (db.inventory || []).find(function (i) { return i.sku === sku; });
            if (inv) {
              var curFisik = inv.fisik !== undefined ? inv.fisik : (inv.physical || 0);
              var curHold = inv.tertahan !== undefined ? inv.tertahan : (inv.held || 0);
              var curRes = inv.reservasi !== undefined ? inv.reservasi : (inv.reserved || 0);
              inv.fisik = curFisik + passed + hold;
              inv.tertahan = curHold + hold;
              inv.layak = Math.max(0, inv.fisik - inv.tertahan);
              inv.tersedia = Math.max(0, inv.layak - curRes);
              inv.physical = inv.fisik;
              inv.held = inv.tertahan;
              inv.location = rack;
            } else {
              db.inventory.push({
                sku: sku,
                fisik: passed + hold,
                tertahan: hold,
                layak: passed,
                reservasi: 0,
                tersedia: passed,
                physical: passed + hold,
                held: hold,
                reserved: 0,
                location: rack
              });
            }

            db.stockLedger = db.stockLedger || [];
            db.stockLedger.unshift({
              id: 'MUT-' + Math.floor(Math.random() * 90000 + 10000),
              date: grDate,
              refDoc: grId,
              sku: sku,
              type: 'MASUK',
              qty: passed + hold,
              balanceAfter: inv ? inv.fisik : (passed + hold),
              pic: inspector,
              officer: inspector
            });
          });

          po.statusPenerimaan = 'Diterima Gudang';
          po.status = 'Selesai';
          addAuditLog('GOODS-RECEIPT', grId, 'Menerima barang & uji QC untuk PO ' + po.id + ' (' + docRef + ') oleh ' + inspector);
          saveDatabase(db);
          showToast('Goods Receipt ' + grId + ' berhasil disimpan & saldo stok diperbarui!');
          setTimeout(function () {
            window.location.href = 'inventory.html#gr';
          }, 200);
        });
      }
    }
  };

  var DeliveryCreatePageController = {
    init: function () {
      if (!document.getElementById('erpDeliveryCreatePage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var ordSel = document.getElementById('delivOrderSelect');
      var dateInp = document.getElementById('delivDate');
      var tbody = document.getElementById('pageDeliveryItemsTbody');
      var destArea = document.getElementById('delivDestination');
      var form = document.getElementById('formCreateDeliveryPage');

      if (dateInp) dateInp.value = new Date().toISOString().split('T')[0];

      if (ordSel) {
        var approvedOrders = (db.orders || []).filter(function (o) {
          return o.statusApproval === 'Disetujui' && o.statusPengiriman !== 'Terkirim Penuh';
        });

        ordSel.innerHTML = '<option value="">-- Pilih Pesanan Pelanggan --</option>' +
          approvedOrders.map(function (o) {
            return '<option value="' + escapeHtml(o.id) + '">' + escapeHtml(o.id + ' — ' + o.customerName) + '</option>';
          }).join('');

        ordSel.addEventListener('change', function () {
          var ordId = ordSel.value;
          var ord = (db.orders || []).find(function (o) { return o.id === ordId; });
          if (!tbody) return;
          if (!ord) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:16px;">Silakan pilih SO terlebih dahulu.</td></tr>';
            if (destArea) destArea.value = '';
            return;
          }

          var cust = (db.customers || []).find(function (c) { return c.id === ord.customerId; }) || {};
          if (destArea) destArea.value = cust.address || 'Kawasan Industri, Gudang Penerima';

          var curYear = String(new Date().getFullYear());
          tbody.innerHTML = (ord.items || []).map(function (it, idx) {
            var inv = (db.inventory || []).find(function (i) { return i.sku === it.sku; }) || {};
            var res = inv.reservasi !== undefined ? inv.reservasi : (inv.reserved || 0);
            var defSeal = 'SGL-' + it.sku.replace(/[^A-Z0-9]/g, '').slice(-4) + '-' + curYear.slice(-2) + String(idx + 1).padStart(2, '0');
            return (
              '<tr>' +
              '<td data-label="Pilih Kirim" style="text-align:center;"><input type="checkbox" class="deliv-item-check" checked /></td>' +
              '<td class="cell-row-full cell-row-top" data-label="Deskripsi SKU Barang"><strong class="deliv-sku">' + escapeHtml(it.sku) + '</strong><br><span class="cell-subtext">' + escapeHtml(it.name) + '</span></td>' +
              '<td data-label="Qty Dipesan" style="text-align:center;">' + it.qty + '</td>' +
              '<td data-label="Stok Reservasi" style="text-align:center; font-weight:600; color:var(--erp-navy);">' + res + '</td>' +
              '<td class="cell-row-bottom" data-label="Qty Kirim"><input type="number" class="erp-input deliv-qty-send" min="1" max="' + it.qty + '" value="' + Math.min(it.qty, Math.max(1, res)) + '" style="text-align:center;" required /></td>' +
              '<td data-label="Kode Tahun"><input type="text" class="erp-input deliv-year-code" value="' + escapeHtml(curYear) + '" placeholder="2026" required /></td>' +
              '<td data-label="Nomor Segel"><input type="text" class="erp-input deliv-seal-number" value="' + escapeHtml(defSeal) + '" placeholder="SGL-XXXX" required /></td>' +
              '<td data-label="Satuan" style="text-align:center;">' + escapeHtml(it.unit || 'Unit') + '</td>' +
              '</tr>'
            );
          }).join('');
        });

        if (approvedOrders.length > 0) {
          ordSel.value = approvedOrders[0].id;
          ordSel.dispatchEvent(new Event('change'));
        }
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var ordId = ordSel.value;
          var ord = (db.orders || []).find(function (o) { return o.id === ordId; });
          if (!ord) {
            showToast('Pilih pesanan yang valid.');
            return;
          }

          var sjId = 'SJ-' + new Date().getFullYear() + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(Math.floor(Math.random() * 9000) + 1000);
          var delivDate = dateInp.value;
          var courier = (document.getElementById('delivCourier').value || '').trim();
          var driver = (document.getElementById('delivDriver').value || '').trim();
          var plate = (document.getElementById('delivVehiclePlate').value || '').trim();
          var dest = (destArea ? destArea.value : '').trim();
          var notes = (document.getElementById('delivNotes').value || '').trim();

          var sentItems = [];
          tbody.querySelectorAll('tr').forEach(function (tr) {
            var check = tr.querySelector('.deliv-item-check');
            if (check && check.checked) {
              var sku = tr.querySelector('.deliv-sku').textContent.trim();
              var qty = parseInt(tr.querySelector('.deliv-qty-send').value, 10) || 0;
              var yearCode = (tr.querySelector('.deliv-year-code').value || '').trim() || String(new Date().getFullYear());
              var sealNumber = (tr.querySelector('.deliv-seal-number').value || '').trim() || ('SGL-' + sku.slice(-4));
              var prod = (db.products || []).find(function (p) { return p.sku === sku; }) || {};

              var inv = (db.inventory || []).find(function (i) { return i.sku === sku; });
              if (inv) {
                var curFisik = inv.fisik !== undefined ? inv.fisik : (inv.physical || 0);
                var curHold = inv.tertahan !== undefined ? inv.tertahan : (inv.held || 0);
                var curRes = inv.reservasi !== undefined ? inv.reservasi : (inv.reserved || 0);
                inv.fisik = Math.max(0, curFisik - qty);
                inv.reservasi = Math.max(0, curRes - qty);
                inv.layak = Math.max(0, inv.fisik - curHold);
                inv.tersedia = Math.max(0, inv.layak - inv.reservasi);
                inv.physical = inv.fisik;
                inv.reserved = inv.reservasi;
              }

              db.stockLedger = db.stockLedger || [];
              db.stockLedger.unshift({
                id: 'MUT-' + Math.floor(Math.random() * 90000 + 10000),
                date: delivDate,
                refDoc: sjId,
                sku: sku,
                type: 'KELUAR',
                qty: qty,
                balanceAfter: inv ? inv.fisik : 0,
                pic: driver + ' (' + plate + ')',
                officer: driver + ' (' + plate + ')'
              });

              sentItems.push({
                sku: sku,
                name: prod.name || sku,
                qty: qty,
                unit: prod.unit || 'Unit',
                yearCode: yearCode,
                sealNumber: sealNumber,
                warrantyMonths: prod.warrantyMonths || 12
              });
            }
          });

          if (sentItems.length === 0) {
            showToast('Pilih minimal 1 item untuk dikirim.');
            return;
          }

          var newDelivery = {
            id: sjId,
            orderId: ord.id,
            clientPoNumber: ord.clientPoNumber,
            customerName: ord.customerName,
            deliveryDate: delivDate,
            courier: courier,
            driver: driver,
            driverName: driver,
            vehiclePlate: plate,
            recipientPic: ord.customerName,
            destination: dest,
            address: dest,
            status: 'Sedang Dikirim',
            items: sentItems,
            notes: notes
          };

          db.deliveries = db.deliveries || [];
          db.deliveries.unshift(newDelivery);

          // Otomatis terbitkan Surat Garansi & catat Segel History (mulai dari Tanggal Surat Jalan)
          db.warranties = db.warranties || [];
          sentItems.forEach(function (item, idx) {
            var wId = 'GAR-' + delivDate.replace(/-/g, '').slice(0, 6) + '-' + String(Math.floor(Math.random() * 9000) + 1000) + (sentItems.length > 1 ? '-' + (idx + 1) : '');
            var durMonths = Number(item.warrantyMonths) || 12;
            var endDate = addMonthsToDateStr(delivDate, durMonths);
            db.warranties.unshift({
              id: wId,
              refDeliveryId: sjId,
              orderId: ord.id,
              customerId: ord.customerId || '',
              customerName: ord.customerName,
              sku: item.sku,
              productName: item.name,
              qty: item.qty,
              unit: item.unit,
              yearCode: item.yearCode,
              sealNumber: item.sealNumber,
              startDate: delivDate,
              endDate: endDate,
              durationMonths: durMonths,
              status: 'Aktif',
              sealHistory: [
                {
                  date: delivDate,
                  event: 'Penerbitan Surat Jalan ' + sjId,
                  customerName: ord.customerName,
                  yearCode: item.yearCode,
                  sealNumber: item.sealNumber,
                  note: 'Garansi ' + durMonths + ' bulan aktif otomatis terhitung dari tanggal Surat Jalan.'
                }
              ]
            });
          });

          ord.statusPengiriman = 'Terkirim Sebagian';
          addAuditLog('DELIVERY-CREATE', sjId, 'Menerbitkan Surat Jalan ' + sjId + ' + Surat Garansi otomatis untuk ' + ord.customerName + ' (armada ' + plate + ')');
          saveDatabase(db);
          showToast('Surat Jalan ' + sjId + ' & Surat Garansi otomatis berhasil diterbitkan!');
          setTimeout(function () {
            window.location.href = 'delivery.html';
          }, 200);
        });
      }
    }
  };

  var DeliveryBastPageController = {
    init: function () {
      if (!document.getElementById('erpDeliveryBastPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var params = new URLSearchParams(window.location.search);
      var delivId = params.get('id');
      var deliv = (db.deliveries || []).find(function (d) { return d.id === delivId; });

      var docIdEl = document.getElementById('bastDocId');
      var custEl = document.getElementById('bastCustomerName');
      var courierEl = document.getElementById('bastCourierVehicle');
      var dateInp = document.getElementById('bastReceivedDate');
      var form = document.getElementById('formUploadBastPage');

      if (!deliv) {
        showToast('Dokumen pengiriman tidak ditemukan.');
        return;
      }

      if (docIdEl) docIdEl.textContent = deliv.id;
      if (custEl) custEl.textContent = deliv.customerName;
      if (courierEl) courierEl.textContent = (deliv.driver || deliv.driverName || deliv.courier || '-') + ' (' + (deliv.vehiclePlate || '-') + ')';
      if (dateInp) dateInp.value = new Date().toISOString().split('T')[0];

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var receiver = (document.getElementById('bastReceiverName').value || '').trim();
          var bastDate = dateInp.value;
          var fileEl = document.getElementById('bastFile');
          var fileName = (fileEl && fileEl.files && fileEl.files.length > 0) ? fileEl.files[0].name : ('BAST-' + deliv.id + '-Signed.pdf');

          deliv.status = 'Terkirim & BAST';
          deliv.bastFileName = fileName;
          deliv.recipientPic = receiver;

          var ord = (db.orders || []).find(function (o) { return o.id === deliv.orderId; });
          if (ord) {
            ord.statusPengiriman = 'Terkirim Penuh';
            if (ord.statusPenagihan === 'Lunas') {
              ord.statusOrder = 'Selesai';
            }
          }

          db.archives = db.archives || [];
          db.archives.unshift({
            id: 'ARC-' + new Date().getFullYear() + '-' + String(Math.floor(Math.random() * 9000) + 1000),
            docType: 'Surat Jalan & BAST',
            docNumber: deliv.id,
            refId: deliv.orderId,
            partner: deliv.customerName,
            date: bastDate,
            fileName: fileName,
            uploadedBy: 'Budi Santoso (Kepala Gudang)'
          });

          addAuditLog('BAST-UPLOAD', deliv.id, 'Verifikasi BAST fisik ' + deliv.id + ' penerima ' + receiver);
          saveDatabase(db);
          showToast('BAST untuk ' + deliv.id + ' berhasil diverifikasi & disimpan!');
          setTimeout(function () {
            window.location.href = 'delivery.html';
          }, 200);
        });
      }
    }
  };

  var DeliveryPrintPageController = {
    init: function () {
      if (!document.getElementById('erpDeliveryPrintPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var params = new URLSearchParams(window.location.search);
      var delivId = params.get('id');
      var container = document.getElementById('deliveryPrintContainer');
      if (!container) return;

      var deliv = (db.deliveries || []).find(function (d) { return d.id === delivId; });
      if (!deliv) {
        container.innerHTML = '<p>Dokumen Surat Jalan tidak ditemukan.</p><a href="delivery.html" class="btn-erp btn-erp-primary">Kembali</a>';
        return;
      }

      var ord = (db.orders || []).find(function (o) { return o.id === deliv.orderId; }) || {};
      var cust = (db.customers || []).find(function (c) { return c.id === ord.customerId; }) || {};

      var itemsRows = (deliv.items || []).map(function (it, idx) {
        return (
          '<tr>' +
          '<td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td><strong>' + escapeHtml(it.sku) + '</strong></td>' +
          '<td>' + escapeHtml(it.name) + '</td>' +
          '<td style="text-align:center; font-weight:700;">' + it.qty + ' ' + escapeHtml(it.unit || 'Unit') + '</td>' +
          '<td>Thn: <strong>' + escapeHtml(it.yearCode || '-') + '</strong> • Segel: <span class="cell-code">' + escapeHtml(it.sealNumber || '-') + '</span></td>' +
          '</tr>'
        );
      }).join('');

      container.innerHTML =
        '<div class="erp-official-doc">' +
        '  <div class="erp-doc-header">' +
        '    <div class="erp-doc-brand">' +
        '      <div>' +
        '        <div class="erp-doc-company-name">PT NUSANTARA PUNCAK PERKASA</div>' +
        '        <div class="erp-doc-company-info">Solusi Daya Industri B2B Terpadu: Baterai, UPS, Stabilizer & Solar Power</div>' +
        '        <div class="erp-doc-company-info">' + escapeHtml(db.meta.address) + ' • Telp: (021) 8834-9021</div>' +
        '      </div>' +
        '    </div>' +
        '    <div class="erp-doc-title-block">' +
        '      <div class="erp-doc-title">SURAT JALAN PENGIRIMAN</div>' +
        '      <div class="erp-doc-number">' + escapeHtml(deliv.id) + '</div>' +
        '      <div class="cell-subtext">Tanggal Kirim: ' + escapeHtml(deliv.deliveryDate) + '</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-meta-grid">' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Tujuan Pengiriman:</span><strong class="erp-doc-meta-val">' + escapeHtml(deliv.customerName) + '</strong></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Alamat Proyek/Site:</span><span class="erp-doc-meta-val">' + escapeHtml(deliv.destination || cust.address || 'Kawasan Industri') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">PIC Penerima Lokasi:</span><span class="erp-doc-meta-val">' + escapeHtml(deliv.recipientPic || cust.pic || '-') + '</span></div>' +
        '    </div>' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Referensi SO:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(deliv.orderId) + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">No. PO Klien:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(ord.clientPoNumber || '-') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Pengemudi / Nopol:</span><span class="erp-doc-meta-val">' + escapeHtml((deliv.driver || deliv.driverName || deliv.courier || 'Kurir Logistik') + (deliv.vehiclePlate ? (' • ' + deliv.vehiclePlate) : '')) + '</span></div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-table-wrap">' +
        '    <table class="erp-doc-table">' +
        '      <thead>' +
        '        <tr>' +
        '          <th style="width:40px; text-align:center;">No</th>' +
        '          <th style="width:140px;">Kode SKU</th>' +
        '          <th>Deskripsi Spesifikasi Barang</th>' +
        '          <th style="width:110px; text-align:center;">Kuantitas Fisik</th>' +
        '          <th style="width:200px;">Keterangan Inspeksi</th>' +
        '        </tr>' +
        '      </thead>' +
        '      <tbody>' + itemsRows + '</tbody>' +
        '    </table>' +
        '  </div>' +
        '  <div class="erp-doc-signatures-4">' +
        '    <div class="erp-signature-box"><div class="erp-signature-role">Dibuat Oleh (Admin/Sales)</div><div class="erp-signature-space"></div><div class="erp-signature-signer">Nadia Pramesti<br><span class="cell-subtext-sm">Sales &amp; Operasional</span></div></div>' +
        '    <div class="erp-signature-box"><div class="erp-signature-role">Gudang Pengirim (Checker)</div><div class="erp-signature-space"></div><div class="erp-signature-signer">Budi Santoso<br><span class="cell-subtext-sm">Kepala Gudang NPP</span></div></div>' +
        '    <div class="erp-signature-box"><div class="erp-signature-role">Pengemudi / Kurir</div><div class="erp-signature-space"></div><div class="erp-signature-signer">' + escapeHtml(deliv.driver || deliv.driverName || deliv.courier || 'Kurir Logistik') + '<br><span class="cell-subtext-sm">Ekspedisi Logistik</span></div></div>' +
        '    <div class="erp-signature-box"><div class="erp-signature-role">Diterima Lengkap (Pelanggan)</div><div class="erp-signature-space"></div><div class="erp-signature-signer">' + escapeHtml(deliv.recipientPic || deliv.customerName) + '<br><span class="cell-subtext-sm">Tanda Tangan &amp; Cap Basah</span></div></div>' +
        '  </div>' +
        '</div>';
    }
  };

  var BillingCreatePageController = {
    init: function () {
      if (!document.getElementById('erpBillingCreatePage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var ordSel = document.getElementById('invOrderSelect');
      var typeSel = document.getElementById('invBillingType');
      var dateInp = document.getElementById('invDate');
      var dueInp = document.getElementById('invDueDate');
      var form = document.getElementById('formCreateInvoicePage');

      var today = new Date().toISOString().split('T')[0];
      var due = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
      if (dateInp) dateInp.value = today;
      if (dueInp) dueInp.value = due;

      var updateCalc = function () {
        var ordId = ordSel ? ordSel.value : '';
        var ord = (db.orders || []).find(function (o) { return o.id === ordId; });
        var bType = typeSel ? typeSel.value : 'Pelunasan 100%';

        var dpp = 0;
        if (ord) {
          var ratio = 1;
          if (bType.indexOf('30%') !== -1) ratio = 0.3;
          else if (bType.indexOf('50%') !== -1) ratio = 0.5;
          else if (bType.indexOf('20%') !== -1) ratio = 0.2;
          dpp = Math.round((ord.dpp || 0) * ratio);
        }

        var ppn = Math.round(dpp * 0.11);
        var grand = dpp + ppn;

        var dppEl = document.getElementById('invCalcDpp');
        var ppnEl = document.getElementById('invCalcPpn');
        var totalEl = document.getElementById('invCalcTotal');
        if (dppEl) dppEl.textContent = formatRupiah(dpp);
        if (ppnEl) ppnEl.textContent = formatRupiah(ppn);
        if (totalEl) totalEl.textContent = formatRupiah(grand);
      };

      if (ordSel) {
        var unbilledOrders = (db.orders || []).filter(function (o) {
          return o.statusApproval === 'Disetujui' && o.statusPenagihan !== 'Lunas';
        });

        ordSel.innerHTML = '<option value="">-- Pilih Pesanan Pelanggan --</option>' +
          unbilledOrders.map(function (o) {
            return '<option value="' + escapeHtml(o.id) + '">' + escapeHtml(o.id + ' — ' + o.customerName + ' (' + formatRupiah(o.total) + ')') + '</option>';
          }).join('');

        ordSel.addEventListener('change', updateCalc);
        if (typeSel) typeSel.addEventListener('change', updateCalc);

        if (unbilledOrders.length > 0) {
          ordSel.value = unbilledOrders[0].id;
          updateCalc();
        }
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var ordId = ordSel.value;
          var ord = (db.orders || []).find(function (o) { return o.id === ordId; });
          if (!ord) {
            showToast('Pilih pesanan yang valid.');
            return;
          }

          var bType = typeSel.value;
          var invDate = dateInp.value;
          var dueDate = dueInp.value;
          var notes = (document.getElementById('invNotes').value || '').trim();

          var ratio = 1;
          if (bType.indexOf('30%') !== -1) ratio = 0.3;
          else if (bType.indexOf('50%') !== -1) ratio = 0.5;
          else if (bType.indexOf('20%') !== -1) ratio = 0.2;

          var dpp = Math.round((ord.dpp || 0) * ratio);
          var ppn = Math.round(dpp * 0.11);
          var total = dpp + ppn;

          var invId = 'INV-' + new Date().getFullYear() + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(Math.floor(Math.random() * 9000) + 1000);

          var newInv = {
            id: invId,
            orderId: ord.id,
            customerName: ord.customerName,
            clientPoNumber: ord.clientPoNumber,
            invoiceDate: invDate,
            dueDate: dueDate,
            billingType: bType,
            bankAccount: 'Bank Central Asia (BCA) 521-098-7741',
            dpp: dpp,
            ppn: ppn,
            total: total,
            paidAmount: 0,
            status: 'Belum Dibayar',
            items: ord.items || [],
            notes: notes
          };

          db.invoices = db.invoices || [];
          db.invoices.unshift(newInv);

          ord.statusPenagihan = (ratio === 1) ? 'Invoice Terbit' : 'Ditagih Sebagian';
          addAuditLog('INVOICE-CREATE', invId, 'Menerbitkan invoice komersial ' + invId + ' (' + bType + ') untuk ' + ord.customerName + ' senilai ' + formatRupiah(total));
          saveDatabase(db);
          showToast('Invoice Penjualan ' + invId + ' berhasil diterbitkan!');
          setTimeout(function () {
            window.location.href = 'billing.html';
          }, 200);
        });
      }
    }
  };

  var BillingPaymentPageController = {
    init: function () {
      if (!document.getElementById('erpBillingPaymentPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var params = new URLSearchParams(window.location.search);
      var invId = params.get('id');
      var inv = (db.invoices || []).find(function (i) { return i.id === invId; });

      var invNoEl = document.getElementById('payInvNumber');
      var custEl = document.getElementById('payCustomerName');
      var totalEl = document.getElementById('payInvoiceTotal');
      var amountInp = document.getElementById('payAmount');
      var dateInp = document.getElementById('payDate');
      var form = document.getElementById('formRecordPaymentPage');

      if (!inv) {
        showToast('Dokumen invoice tagihan tidak ditemukan.');
        return;
      }

      var remaining = Math.max(0, (inv.total || 0) - (inv.paidAmount || 0));

      if (invNoEl) invNoEl.textContent = inv.id;
      if (custEl) custEl.textContent = inv.customerName;
      if (totalEl) totalEl.textContent = formatRupiah(inv.total) + ' (Sisa: ' + formatRupiah(remaining) + ')';
      if (dateInp) dateInp.value = new Date().toISOString().split('T')[0];
      if (amountInp) amountInp.value = remaining;

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var payAmount = parseFloat(amountInp.value) || 0;
          var payDate = dateInp.value;
          var bank = document.getElementById('payBank').value;
          var ref = (document.getElementById('payRefNumber').value || '').trim();

          inv.paidAmount = Math.min(inv.total, (inv.paidAmount || 0) + payAmount);
          if (inv.paidAmount >= inv.total) {
            inv.status = 'Lunas';
          } else {
            inv.status = 'Dibayar Parsial';
          }

          var ord = (db.orders || []).find(function (o) { return o.id === inv.orderId; });
          if (ord) {
            if (inv.status === 'Lunas') {
              ord.statusPenagihan = 'Lunas';
              ord.statusPembayaran = 'Lunas';
              if (ord.statusPengiriman === 'Terkirim Penuh') {
                ord.statusOrder = 'Selesai';
              }
            } else {
              ord.statusPembayaran = 'Dibayar Sebagian';
            }
          }

          addAuditLog('PAYMENT-RECORD', inv.id, 'Menerima pembayaran ' + formatRupiah(payAmount) + ' via ' + bank + ' (' + ref + ')');
          saveDatabase(db);
          showToast('Pembayaran ' + formatRupiah(payAmount) + ' berhasil dibukukan!');
          setTimeout(function () {
            window.location.href = 'billing.html';
          }, 200);
        });
      }
    }
  };

  var BillingPrintPageController = {
    init: function () {
      if (!document.getElementById('erpBillingPrintPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var params = new URLSearchParams(window.location.search);
      var invId = params.get('id');
      var container = document.getElementById('billingPrintContainer');
      if (!container) return;

      var inv = (db.invoices || []).find(function (i) { return i.id === invId; });
      if (!inv) {
        container.innerHTML = '<p>Dokumen Invoice Penjualan tidak ditemukan.</p><a href="billing.html" class="btn-erp btn-erp-primary">Kembali</a>';
        return;
      }

      var ord = (db.orders || []).find(function (o) { return o.id === inv.orderId; }) || {};
      var cust = (db.customers || []).find(function (c) { return c.id === ord.customerId; }) || {};

      var itemsRows = (inv.items || ord.items || []).map(function (it, idx) {
        var price = it.price || 0;
        var sub = it.subtotal || (it.qty * price);
        return (
          '<tr>' +
          '<td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td><strong>' + escapeHtml(it.sku) + '</strong></td>' +
          '<td>' + escapeHtml(it.name) + '</td>' +
          '<td style="text-align:center; font-weight:700;">' + it.qty + ' ' + escapeHtml(it.unit || 'Unit') + '</td>' +
          '<td style="text-align:right;">' + formatRupiah(price) + '</td>' +
          '<td style="text-align:right; font-weight:700;">' + formatRupiah(sub) + '</td>' +
          '</tr>'
        );
      }).join('');

      container.innerHTML =
        '<div class="erp-official-doc">' +
        '  <div class="erp-doc-header">' +
        '    <div class="erp-doc-brand">' +
        '      <div>' +
        '        <div class="erp-doc-company-name">PT NUSANTARA PUNCAK PERKASA</div>' +
        '        <div class="erp-doc-company-info">Solusi Daya Industri B2B Terpadu: Battery, UPS, Stabilizer & Inverter</div>' +
        '        <div class="erp-doc-company-info">' + escapeHtml(db.meta.address) + ' • NPWP: ' + escapeHtml(db.meta.npwp) + ' • Telp: (021) 8834-9021</div>' +
        '      </div>' +
        '    </div>' +
        '    <div class="erp-doc-title-block">' +
        '      <div class="erp-doc-title">INVOICE PENJUALAN</div>' +
        '      <div class="erp-doc-number">' + escapeHtml(inv.id) + '</div>' +
        '      <div class="cell-subtext">Tanggal Terbit: ' + escapeHtml(inv.invoiceDate) + '</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-meta-grid">' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Ditagihkan Kepada:</span><strong class="erp-doc-meta-val">' + escapeHtml(inv.customerName) + '</strong></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">NPWP Pelanggan:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(cust.npwp || '01.345.678.9-012.000') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Alamat Penagihan:</span><span class="erp-doc-meta-val">' + escapeHtml(cust.address || 'Kawasan Industri') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">PIC Pembelian:</span><span class="erp-doc-meta-val">' + escapeHtml(cust.pic || '-') + '</span></div>' +
        '    </div>' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">No. PO Klien:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(inv.clientPoNumber || ord.clientPoNumber || '-') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Referensi SO:</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(inv.orderId) + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Syarat Pembayaran:</span><span class="erp-doc-meta-val">' + escapeHtml(cust.paymentTerm || ord.paymentTerm || 'Net 30') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Jatuh Tempo:</span><strong class="erp-doc-meta-val" style="color:var(--status-danger-text);">' + escapeHtml(inv.dueDate) + '</strong></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Termin Penagihan:</span><span class="erp-doc-meta-val">' + escapeHtml(inv.billingType || 'Pelunasan 100%') + '</span></div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-table-wrap">' +
        '    <table class="erp-doc-table">' +
        '      <thead>' +
        '        <tr>' +
        '          <th style="width:40px; text-align:center;">No</th>' +
        '          <th style="width:140px;">Kode SKU</th>' +
        '          <th>Deskripsi Spesifikasi Barang</th>' +
        '          <th style="width:100px; text-align:center;">Kuantitas</th>' +
        '          <th style="width:140px; text-align:right;">Harga Satuan B2B</th>' +
        '          <th style="width:150px; text-align:right;">Subtotal DPP</th>' +
        '        </tr>' +
        '      </thead>' +
        '      <tbody>' + itemsRows + '</tbody>' +
        '    </table>' +
        '  </div>' +
        '  <div class="erp-doc-calc-grid">' +
        '    <div class="erp-doc-calc-box">' +
        '      <div class="erp-doc-calc-row"><span>Dasar Pengenaan Pajak (DPP):</span><strong>' + formatRupiah(inv.dpp) + '</strong></div>' +
        '      <div class="erp-doc-calc-row"><span>Pajak Pertambahan Nilai (PPN 11%):</span><strong>' + formatRupiah(inv.ppn) + '</strong></div>' +
        '      <div class="erp-doc-calc-row-grand"><span>TOTAL TAGIHAN:</span><strong>' + formatRupiah(inv.total) + '</strong></div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-terbilang-box">' +
        '    Terbilang: <strong>## ' + escapeHtml(terbilang(inv.total)) + ' ##</strong>' +
        '  </div>' +
        '  <div class="erp-doc-bank-box">' +
        '    <div class="erp-doc-bank-title">Instruksi Pembayaran Transfer Bank:</div>' +
        '    <div class="erp-doc-bank-list">' +
        '      <div>1. <strong>Bank Central Asia (BCA)</strong> — No. Rekening: <strong>521-098-7741</strong> a/n PT Nusantara Puncak Perkasa (KCU Bekasi)</div>' +
        '      <div>2. <strong>Bank Mandiri</strong> — No. Rekening: <strong>156-00-0988234-5</strong> a/n PT Nusantara Puncak Perkasa (KCP Bekasi Juanda)</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-signatures-2">' +
        '    <div class="erp-signature-box"><div class="erp-signature-role">Diterima &amp; Disetujui Oleh (Pelanggan)</div><div class="erp-signature-space"></div><div class="erp-signature-signer">' + escapeHtml(inv.customerName) + '<br><span class="cell-subtext-sm">(Tanda Tangan, Nama Jelas &amp; Cap Perusahaan)</span></div></div>' +
        '    <div class="erp-signature-box"><div class="erp-signature-role">Hormat Kami, PT Nusantara Puncak Perkasa</div><div class="erp-signature-space"><div class="erp-doc-digital-stamp">PT NPP<br>FINANCE<br>OFFICIAL</div></div><div class="erp-signature-signer">Siti Rahmawati / Ir. Darmawan Putra<br><span class="cell-subtext-sm">Finance &amp; Direktur Operasional</span></div></div>' +
        '  </div>' +
        '</div>';
    }
  };

  /* ==========================================================================
     14B. LAPORAN PELANGGAN & OMSET CONTROLLER (MENGGANTIKAN ARSIP & AUDIT — internal/archive.html)
     ========================================================================== */
  var CustomerRevenueController = {
    table: null,

    init: function () {
      if (!document.getElementById('erpRevenueReportPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var self = this;

      this.populateCustomerFilter();
      this.initRevenueTable();
      this.bindFilterActions();
      this.updateRevenueKPIs();

      RoleManager.onChange(function () {
        self.updateRevenueKPIs();
        if (self.table) self.table.render();
      });
    },

    populateCustomerFilter: function () {
      var sel = document.getElementById('revCustomerFilter');
      if (!sel) return;
      var db = window.NPP_ERP_DATA;
      var names = {};
      (db.customers || []).forEach(function (c) { if (c.name) names[c.name] = true; });
      (db.orders || []).forEach(function (o) { if (o.customerName) names[o.customerName] = true; });
      sel.innerHTML = '<option value="ALL">Semua Pelanggan B2B</option>' +
        Object.keys(names).sort().map(function (n) {
          return '<option value="' + escapeHtml(n) + '">' + escapeHtml(n) + '</option>';
        }).join('');
    },

    getFilteredOrders: function () {
      var db = window.NPP_ERP_DATA;
      var searchVal = ((document.getElementById('revSearchInput') || {}).value || '').trim().toLowerCase();
      var startDate = (document.getElementById('revStartDate') || {}).value || '';
      var endDate = (document.getElementById('revEndDate') || {}).value || '';
      var custFilter = (document.getElementById('revCustomerFilter') || {}).value || 'ALL';

      return (db.orders || []).filter(function (o) {
        var oDate = o.orderDate || o.poDate || '';
        if (startDate && oDate && oDate < startDate) return false;
        if (endDate && oDate && oDate > endDate) return false;
        if (custFilter && custFilter !== 'ALL' && o.customerName !== custFilter) return false;
        if (searchVal) {
          var hay = [o.id, o.clientPoNumber, o.customerName, o.statusOrder, o.paymentTerm].join(' ').toLowerCase();
          if (hay.indexOf(searchVal) === -1) return false;
        }
        return true;
      });
    },

    updateRevenueKPIs: function () {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var filtered = this.getFilteredOrders();
      var totalOmset = filtered.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0);
      var totalDpp = filtered.reduce(function (s, o) { return s + (Number(o.dpp) || 0); }, 0);
      var uniqueCusts = {};
      filtered.forEach(function (o) { if (o.customerName) uniqueCusts[o.customerName] = true; });

      var elOmset = document.getElementById('kpiRevTotalOmset');
      var elDpp = document.getElementById('kpiRevTotalDpp');
      var elCount = document.getElementById('kpiRevTotalOrders');
      var elCust = document.getElementById('kpiRevActiveCustomers');

      if (elOmset) elOmset.textContent = roleCfg.canViewPrice ? formatRupiah(totalOmset) : 'Terproteksi';
      if (elDpp) elDpp.textContent = roleCfg.canViewPrice ? formatRupiah(totalDpp) : 'Terproteksi';
      if (elCount) elCount.textContent = filtered.length + ' Transaksi';
      if (elCust) elCust.textContent = Object.keys(uniqueCusts).length + ' PT';
    },

    initRevenueTable: function () {
      var self = this;
      this.table = new TableEngine({
        tbodyId: 'revenueTableBody',
        paginationId: 'revenuePagination',
        searchInputId: 'revSearchInput',
        pageSizeSelectId: 'revPageSize',
        defaultPageSize: 10,
        colSpan: 9,
        getData: function () {
          return self.getFilteredOrders();
        },
        renderRow: function (o) {
          var oDate = o.orderDate || o.poDate || '-';
          var payStat = derivePaymentStatus(o);
          return (
            '<tr>' +
            '<td>' + escapeHtml(oDate) + '</td>' +
            '<td><span class="cell-code">' + escapeHtml(o.id) + '</span></td>' +
            '<td><span class="cell-code">' + escapeHtml(o.clientPoNumber || '-') + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(o.customerName || '-') + '</span></td>' +
            '<td>' + renderStatusBadge(o.statusOrder || o.statusApproval) + '</td>' +
            '<td>' + renderStatusBadge(payStat) + '</td>' +
            '<td class="col-financial"><span class="cell-money">' + formatMoneyRBAC(o.dpp, false) + '</span></td>' +
            '<td class="col-financial"><span class="cell-money">' + formatMoneyRBAC(o.total, false) + '</span></td>' +
            '<td class="no-print"><div class="erp-action-btns"><a href="orders-detail.html?id=' + encodeURIComponent(o.id) + '" class="btn-erp btn-erp-secondary btn-erp-sm">Detail SO</a></div></td>' +
            '</tr>'
          );
        }
      });
      this.table.render();
    },

    bindFilterActions: function () {
      var self = this;
      var triggerRefresh = function () {
        self.updateRevenueKPIs();
        if (self.table) {
          self.table.currentPage = 1;
          self.table.render();
        }
      };

      var startInp = document.getElementById('revStartDate');
      var endInp = document.getElementById('revEndDate');
      var custSel = document.getElementById('revCustomerFilter');
      var searchInp = document.getElementById('revSearchInput');
      var resetBtn = document.getElementById('btnResetRevFilters');
      var exportBtn = document.getElementById('btnExportRevenueCsv');
      var printBtn = document.getElementById('btnPrintRevenueReport');

      if (startInp) startInp.addEventListener('change', triggerRefresh);
      if (endInp) endInp.addEventListener('change', triggerRefresh);
      if (custSel) custSel.addEventListener('change', triggerRefresh);
      if (searchInp) searchInp.addEventListener('input', function () { self.updateRevenueKPIs(); });

      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          if (startInp) startInp.value = '';
          if (endInp) endInp.value = '';
          if (custSel) custSel.value = 'ALL';
          if (searchInp) searchInp.value = '';
          triggerRefresh();
          showToast('Filter laporan direset ke seluruh data.');
        });
      }

      if (exportBtn) {
        exportBtn.addEventListener('click', function () {
          self.exportCsv();
        });
      }

      if (printBtn) {
        printBtn.addEventListener('click', function () {
          window.print();
        });
      }
    },

    exportCsv: function () {
      var rows = this.getFilteredOrders();
      if (!rows.length) {
        showToast('Tidak ada data transaksi pada filter saat ini untuk diekspor.');
        return;
      }
      var headers = ['Tanggal PO', 'No. SO', 'No. PO Klien', 'Nama Pelanggan', 'TOP', 'Status Order', 'Status Pembayaran', 'DPP', 'PPN 11%', 'Total Omset'];
      var csvLines = [headers.join(',')];
      rows.forEach(function (o) {
        var esc = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
        csvLines.push([
          esc(o.orderDate || o.poDate || '-'),
          esc(o.id),
          esc(o.clientPoNumber || '-'),
          esc(o.customerName || '-'),
          esc(o.paymentTerm || '-'),
          esc(o.statusOrder || o.statusApproval || '-'),
          esc(derivePaymentStatus(o)),
          o.dpp || 0,
          o.ppn || 0,
          o.total || 0
        ].join(','));
      });
      var blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'Laporan-Pelanggan-Omset-NPP-' + new Date().toISOString().split('T')[0] + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 500);
      addAuditLog('EXPORT_REVENUE_CSV', 'LAPORAN-OMSET', 'Mengekspor CSV Laporan Pelanggan & Omset (' + rows.length + ' baris)');
      showToast('Laporan CSV (' + rows.length + ' baris) berhasil diunduh!');
    }
  };
  var ArchiveController = CustomerRevenueController;

  /* ==========================================================================
     14C. MODUL GARANSI, SEGEL HISTORY & KLAIM GARANSI (internal/warranty.html)
     ========================================================================== */
  var WarrantyController = {
    certTable: null,
    claimsTable: null,
    uploadedBoxPhotoDataUrl: '',
    uploadedBoxPhotoName: '',

    init: function () {
      if (!document.getElementById('erpWarrantyPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var self = this;

      this.renderKPIs();
      this.bindTabSwitching();
      this.initCertificatesTable();
      this.initClaimsTable();
      this.bindModals();

      RoleManager.onChange(function () {
        self.renderKPIs();
        if (self.certTable) self.certTable.render();
        if (self.claimsTable) self.claimsTable.render();
      });
    },

    renderKPIs: function () {
      var db = window.NPP_ERP_DATA;
      var wList = db.warranties || [];
      var cList = db.warrantyClaims || [];
      var activeCount = wList.filter(function (w) { return computeWarrantyStatus(w) === 'Aktif'; }).length;
      var approvedCount = cList.filter(function (c) { return (c.status || '').indexOf('Disetujui') !== -1; }).length;

      var elT = document.getElementById('kpiWarrantyTotal');
      var elA = document.getElementById('kpiWarrantyActive');
      var elC = document.getElementById('kpiWarrantyClaims');
      var elAp = document.getElementById('kpiWarrantyApproved');
      var tabW = document.getElementById('countTabWarranties');
      var tabC = document.getElementById('countTabClaims');

      if (elT) elT.textContent = wList.length + ' Dokumen';
      if (elA) elA.textContent = activeCount + ' Aktif';
      if (elC) elC.textContent = cList.length + ' Klaim';
      if (elAp) elAp.textContent = approvedCount + ' Unit';
      if (tabW) tabW.textContent = wList.length;
      if (tabC) tabC.textContent = cList.length;
    },

    bindTabSwitching: function () {
      var tabBtns = document.querySelectorAll('[data-warranty-tab]');
      var tabPanes = document.querySelectorAll('[data-warranty-pane]');
      tabBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = btn.getAttribute('data-warranty-tab');
          tabBtns.forEach(function (b) {
            b.classList.toggle('erp-tab-btn-active', b.getAttribute('data-warranty-tab') === target);
          });
          tabPanes.forEach(function (p) {
            p.classList.toggle('tab-pane-active', p.getAttribute('data-warranty-pane') === target);
          });
        });
      });
    },

    initCertificatesTable: function () {
      var self = this;
      this.certTable = new TableEngine({
        tbodyId: 'warrantyTableBody',
        paginationId: 'warrantyPagination',
        searchInputId: 'warrantySearchInput',
        pageSizeSelectId: 'warrantyPageSize',
        defaultPageSize: 5,
        colSpan: 8,
        getData: function () {
          return window.NPP_ERP_DATA.warranties || [];
        },
        filters: [
          {
            selectId: 'warrantyFilterStatus',
            match: function (w, val) { return computeWarrantyStatus(w) === val; }
          }
        ],
        searchFn: function (w, q) {
          var histText = (w.sealHistory || []).map(function (h) {
            return [h.customerName, h.yearCode, h.sealNumber, h.event].join(' ');
          }).join(' ');
          return [w.id, w.customerName, w.refDeliveryId, w.orderId, w.sku, w.productName, w.yearCode, w.sealNumber, histText].join(' ').toLowerCase().indexOf(q) !== -1;
        },
        renderRow: function (w) {
          var statusText = computeWarrantyStatus(w);
          var badgeCls = statusText === 'Aktif' ? 'badge-success' : 'badge-danger';
          var histCount = (w.sealHistory || []).length;

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(w.id) + '</span><span class="cell-subtext">' + (w.durationMonths || 12) + ' Bulan</span></td>' +
            '<td><strong>' + escapeHtml(w.startDate) + '</strong><span class="cell-subtext">s/d ' + escapeHtml(w.endDate) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(w.customerName) + '</span><span class="cell-subtext">SJ: ' + escapeHtml(w.refDeliveryId || '-') + '</span></td>' +
            '<td><strong>' + escapeHtml(w.productName) + '</strong><span class="cell-subtext">' + escapeHtml(w.sku) + ' • ' + w.qty + ' ' + escapeHtml(w.unit || 'Unit') + '</span></td>' +
            '<td><span class="cell-code">' + escapeHtml(w.yearCode || '-') + '</span></td>' +
            '<td><span class="cell-code">' + escapeHtml(w.sealNumber || '-') + '</span><span class="cell-subtext">' + histCount + ' catatan segel</span></td>' +
            '<td><span class="badge-status ' + badgeCls + '">' + escapeHtml(statusText) + '</span></td>' +
            '<td><div class="erp-action-btns">' +
              '<a href="warranty-print.html?id=' + encodeURIComponent(w.id) + '" class="btn-erp btn-erp-primary btn-erp-sm">Cetak Garansi</a>' +
              '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-seal-history="' + escapeHtml(w.id) + '">History</button>' +
              '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-open-claim-w="' + escapeHtml(w.id) + '">Klaim</button>' +
            '</div></td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('warrantyTableBody');
          if (!tbody) return;
          tbody.querySelectorAll('[data-seal-history]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.openSealHistoryModal(btn.getAttribute('data-seal-history'));
            });
          });
          tbody.querySelectorAll('[data-open-claim-w]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.openClaimModal(btn.getAttribute('data-open-claim-w'));
            });
          });
        }
      });
      this.certTable.render();
    },

    initClaimsTable: function () {
      var self = this;
      this.claimsTable = new TableEngine({
        tbodyId: 'claimsTableBody',
        paginationId: 'claimsPagination',
        searchInputId: 'claimSearchInput',
        pageSizeSelectId: 'claimPageSize',
        defaultPageSize: 5,
        colSpan: 7,
        getData: function () {
          return window.NPP_ERP_DATA.warrantyClaims || [];
        },
        filters: [
          {
            selectId: 'claimFilterStatus',
            match: function (c, val) { return c.status === val; }
          }
        ],
        searchFn: function (c, q) {
          return [c.id, c.warrantyId, c.customerName, c.sku, c.productName, c.yearCode, c.sealNumber, c.issueDesc].join(' ').toLowerCase().indexOf(q) !== -1;
        },
        renderRow: function (c) {
          var badgeCls = 'badge-warning';
          if ((c.status || '').indexOf('Disetujui') !== -1) badgeCls = 'badge-success';
          else if ((c.status || '').indexOf('Ditolak') !== -1) badgeCls = 'badge-danger';

          var thumbHtml = c.boxPhotoDataUrl
            ? '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-view-claim-photo="' + escapeHtml(c.id) + '">' +
                '<img src="' + c.boxPhotoDataUrl + '" alt="Foto Kardus" class="erp-claim-thumb" />' +
                '<span>Lihat Foto</span>' +
              '</button>'
            : '<span class="cell-subtext">' + escapeHtml(c.boxPhotoName || 'Tidak ada foto') + '</span>';

          var actions = c.status === 'Menunggu Verifikasi'
            ? '<button type="button" class="btn-erp btn-erp-success btn-erp-sm" data-approve-claim="' + escapeHtml(c.id) + '">Setujui</button>' +
              '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-reject-claim="' + escapeHtml(c.id) + '">Tolak</button>'
            : '<span class="cell-subtext">Terverifikasi</span>';

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(c.id) + '</span><span class="cell-subtext">' + escapeHtml(c.claimDate) + '</span></td>' +
            '<td><span class="cell-code">' + escapeHtml(c.warrantyId) + '</span><span class="cell-client">' + escapeHtml(c.customerName) + '</span></td>' +
            '<td><strong>' + escapeHtml(c.sku) + '</strong><span class="cell-subtext">Thn ' + escapeHtml(c.yearCode) + ' • Segel: ' + escapeHtml(c.sealNumber) + '</span></td>' +
            '<td><span>' + escapeHtml(c.issueDesc) + '</span></td>' +
            '<td>' + thumbHtml + '</td>' +
            '<td><span class="badge-status ' + badgeCls + '">' + escapeHtml(c.status) + '</span></td>' +
            '<td><div class="erp-action-btns">' + actions + '</div></td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('claimsTableBody');
          if (!tbody) return;
          tbody.querySelectorAll('[data-view-claim-photo]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.openClaimPhotoModal(btn.getAttribute('data-view-claim-photo'));
            });
          });
          tbody.querySelectorAll('[data-approve-claim]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.updateClaimStatus(btn.getAttribute('data-approve-claim'), 'Disetujui / Tukar Segel');
            });
          });
          tbody.querySelectorAll('[data-reject-claim]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              self.updateClaimStatus(btn.getAttribute('data-reject-claim'), 'Ditolak');
            });
          });
        }
      });
      this.claimsTable.render();
    },

    bindModals: function () {
      var self = this;
      var modal = document.getElementById('modalWarrantyClaim');
      var openBtn = document.getElementById('btnOpenWarrantyClaimModal');
      var closeBtn = document.getElementById('btnCloseClaimModal');
      var cancelBtn = document.getElementById('btnCancelClaimModal');
      var form = document.getElementById('formWarrantyClaim');
      var wSel = document.getElementById('claimWarrantySelect');
      var dateInp = document.getElementById('claimDateInput');
      var photoInp = document.getElementById('claimBoxPhotoInput');

      var validateDateRange = function () {
        var infoBox = document.getElementById('claimRangeValidationInfo');
        if (!wSel || !infoBox) return true;
        var w = (window.NPP_ERP_DATA.warranties || []).find(function (item) { return item.id === wSel.value; });
        if (!w) return false;
        var cDate = dateInp ? dateInp.value : '';
        var inRange = (!cDate) || (cDate >= w.startDate && cDate <= w.endDate);
        if (inRange) {
          infoBox.innerHTML = '<strong>Masa Garansi Valid:</strong> ' + escapeHtml(w.startDate) + ' s/d ' + escapeHtml(w.endDate) + ' (' + (w.durationMonths || 12) + ' Bulan dari Tanggal Surat Jalan). Klaim dapat diajukan.';
        } else {
          infoBox.innerHTML = '<strong style="color:var(--status-danger-text);">DILUAR MASA GARANSI:</strong> Masa garansi unit ini hanya berlaku <strong>' + escapeHtml(w.startDate) + ' s/d ' + escapeHtml(w.endDate) + '</strong>. Tanggal klaim (' + escapeHtml(cDate) + ') tidak memenuhi syarat.';
        }
        return inRange;
      };

      if (modal) {
        var closeModal = function () { modal.classList.remove('modal-open'); };
        if (openBtn) openBtn.addEventListener('click', function () { self.openClaimModal(''); });
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
        modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

        if (wSel) wSel.addEventListener('change', validateDateRange);
        if (dateInp) dateInp.addEventListener('change', validateDateRange);

        if (photoInp) {
          photoInp.addEventListener('change', function () {
            var file = photoInp.files && photoInp.files[0];
            var previewBox = document.getElementById('claimPhotoPreviewBox');
            var previewImg = document.getElementById('claimPhotoPreviewImg');
            var previewName = document.getElementById('claimPhotoFileName');
            if (!file) {
              self.uploadedBoxPhotoDataUrl = '';
              self.uploadedBoxPhotoName = '';
              if (previewBox) previewBox.classList.add('erp-hidden');
              return;
            }
            self.uploadedBoxPhotoName = file.name;
            var reader = new FileReader();
            reader.onload = function (ev) {
              self.uploadedBoxPhotoDataUrl = ev.target.result;
              if (previewImg) previewImg.src = self.uploadedBoxPhotoDataUrl;
              if (previewName) previewName.textContent = 'Foto Kardus: ' + file.name;
              if (previewBox) previewBox.classList.remove('erp-hidden');
            };
            reader.readAsDataURL(file);
          });
        }

        if (form) {
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            var db = window.NPP_ERP_DATA;
            var w = (db.warranties || []).find(function (item) { return item.id === wSel.value; });
            if (!w) {
              showToast('Pilih nomor garansi yang valid.');
              return;
            }

            var claimDate = dateInp.value;
            if (!claimDate || claimDate < w.startDate || claimDate > w.endDate) {
              showToast('Klaim ditolak: Tanggal klaim berada di luar rentang garansi (' + w.startDate + ' s/d ' + w.endDate + ').');
              validateDateRange();
              return;
            }

            if (!photoInp.files || photoInp.files.length === 0 || !self.uploadedBoxPhotoDataUrl) {
              showToast('WAJIB mengunggah foto kardus garansi sebagai bukti klaim!');
              return;
            }

            var newSeal = (document.getElementById('claimNewSealInput').value || '').trim();
            var issueDesc = (document.getElementById('claimIssueInput').value || '').trim();
            var claimId = 'KLM-' + claimDate.replace(/-/g, '').slice(0, 6) + '-' + String(Math.floor(Math.random() * 9000) + 1000);

            db.warrantyClaims = db.warrantyClaims || [];
            db.warrantyClaims.unshift({
              id: claimId,
              warrantyId: w.id,
              customerName: w.customerName,
              sku: w.sku,
              productName: w.productName,
              yearCode: w.yearCode,
              sealNumber: w.sealNumber,
              newSealNumber: newSeal || w.sealNumber,
              claimDate: claimDate,
              startDate: w.startDate,
              endDate: w.endDate,
              issueDesc: issueDesc,
              boxPhotoName: self.uploadedBoxPhotoName,
              boxPhotoDataUrl: self.uploadedBoxPhotoDataUrl,
              status: 'Menunggu Verifikasi'
            });

            if (newSeal && newSeal !== w.sealNumber) {
              w.sealHistory = w.sealHistory || [];
              w.sealHistory.unshift({
                date: claimDate,
                event: 'Pengajuan Klaim Garansi ' + claimId,
                customerName: w.customerName,
                yearCode: w.yearCode,
                sealNumber: newSeal,
                note: 'Pergantian / update segel baru dari klaim (' + w.sealNumber + ' -> ' + newSeal + ')'
              });
              w.sealNumber = newSeal;
            }

            saveDatabase(db);
            addAuditLog('WARRANTY_CLAIM_CREATE', claimId, 'Mengajukan klaim garansi ' + w.id + ' (' + w.customerName + ') dengan foto kardus: ' + self.uploadedBoxPhotoName);
            self.renderKPIs();
            if (self.certTable) self.certTable.render();
            if (self.claimsTable) self.claimsTable.render();
            form.reset();
            self.uploadedBoxPhotoDataUrl = '';
            self.uploadedBoxPhotoName = '';
            var previewBox = document.getElementById('claimPhotoPreviewBox');
            if (previewBox) previewBox.classList.add('erp-hidden');
            closeModal();
            showToast('Klaim garansi ' + claimId + ' berhasil diajukan & tervalidasi dalam masa garansi!');

            var claimTab = document.querySelector('[data-warranty-tab="claims"]');
            if (claimTab) claimTab.click();
          });
        }
      }

      // Modal History Segel & PT
      var hModal = document.getElementById('modalSealHistory');
      var hClose = document.getElementById('btnCloseSealHistoryModal');
      var hDismiss = document.getElementById('btnDismissSealHistoryModal');
      if (hModal) {
        var closeH = function () { hModal.classList.remove('modal-open'); };
        if (hClose) hClose.addEventListener('click', closeH);
        if (hDismiss) hDismiss.addEventListener('click', closeH);
        hModal.addEventListener('click', function (e) { if (e.target === hModal) closeH(); });
      }

      // Modal Photo Preview
      var pModal = document.getElementById('modalClaimPhotoPreview');
      var pClose = document.getElementById('btnCloseClaimPhotoModal');
      var pDismiss = document.getElementById('btnDismissClaimPhotoModal');
      if (pModal) {
        var closeP = function () { pModal.classList.remove('modal-open'); };
        if (pClose) pClose.addEventListener('click', closeP);
        if (pDismiss) pDismiss.addEventListener('click', closeP);
        pModal.addEventListener('click', function (e) { if (e.target === pModal) closeP(); });
      }
    },

    openClaimModal: function (preWarrantyId) {
      var modal = document.getElementById('modalWarrantyClaim');
      if (!modal) return;
      var db = window.NPP_ERP_DATA;
      var wSel = document.getElementById('claimWarrantySelect');
      var dateInp = document.getElementById('claimDateInput');

      if (wSel) {
        wSel.innerHTML = (db.warranties || []).map(function (w) {
          return '<option value="' + escapeHtml(w.id) + '">' + escapeHtml(w.id + ' — ' + w.customerName + ' • ' + w.sku + ' (Thn ' + w.yearCode + ')') + '</option>';
        }).join('');
        if (preWarrantyId) wSel.value = preWarrantyId;
      }

      if (dateInp) {
        dateInp.value = new Date().toISOString().split('T')[0];
      }
      if (wSel) wSel.dispatchEvent(new Event('change'));
      modal.classList.add('modal-open');
    },

    openSealHistoryModal: function (warrantyId) {
      var db = window.NPP_ERP_DATA;
      var w = (db.warranties || []).find(function (item) { return item.id === warrantyId; });
      if (!w) return;
      var modal = document.getElementById('modalSealHistory');
      var title = document.getElementById('sealHistoryModalTitle');
      var body = document.getElementById('sealHistoryModalBody');
      if (!modal || !body) return;

      if (title) title.textContent = 'History PT, Kode Tahun & Segel — ' + w.id;

      var historyHtml = (w.sealHistory || []).map(function (h) {
        return (
          '<div class="erp-seal-step">' +
          '  <div class="erp-seal-step-head">' +
          '    <span class="erp-seal-step-title">' + escapeHtml(h.event) + '</span>' +
          '    <span class="badge-status badge-info">' + escapeHtml(h.date) + '</span>' +
          '  </div>' +
          '  <div class="erp-seal-step-meta">PT: <strong>' + escapeHtml(h.customerName) + '</strong> • Kode Tahun: <span class="cell-code">' + escapeHtml(h.yearCode) + '</span> • Segel: <span class="cell-code">' + escapeHtml(h.sealNumber) + '</span></div>' +
          '  <div class="erp-seal-step-meta">' + escapeHtml(h.note || '') + '</div>' +
          '</div>'
        );
      }).join('');

      body.innerHTML =
        '<div class="erp-detail-grid" style="margin-bottom:14px;">' +
        '  <div class="erp-detail-item"><span class="erp-detail-label">History PT Terdaftar</span><span class="erp-detail-val">' + escapeHtml(w.customerName) + '</span></div>' +
        '  <div class="erp-detail-item"><span class="erp-detail-label">Produk &amp; SKU</span><span class="erp-detail-val">' + escapeHtml(w.productName) + ' (' + escapeHtml(w.sku) + ')</span></div>' +
        '  <div class="erp-detail-item"><span class="erp-detail-label">Masa Garansi (Dari Tgl SJ)</span><span class="erp-detail-val">' + escapeHtml(w.startDate) + ' s/d ' + escapeHtml(w.endDate) + '</span></div>' +
        '  <div class="erp-detail-item"><span class="erp-detail-label">Kode Tahun &amp; Segel Aktif</span><span class="erp-detail-val cell-code">' + escapeHtml(w.yearCode) + ' • ' + escapeHtml(w.sealNumber) + '</span></div>' +
        '</div>' +
        '<div class="erp-seal-timeline">' + (historyHtml || '<p class="cell-subtext">Belum ada riwayat segel.</p>') + '</div>';

      modal.classList.add('modal-open');
    },

    openClaimPhotoModal: function (claimId) {
      var db = window.NPP_ERP_DATA;
      var c = (db.warrantyClaims || []).find(function (item) { return item.id === claimId; });
      if (!c) return;
      var modal = document.getElementById('modalClaimPhotoPreview');
      var title = document.getElementById('claimPhotoModalTitle');
      var body = document.getElementById('claimPhotoModalBody');
      if (!modal || !body) return;

      if (title) title.textContent = 'Bukti Foto Kardus Garansi — ' + c.id;
      body.innerHTML =
        '<div class="erp-detail-grid" style="margin-bottom:12px;">' +
        '  <div class="erp-detail-item"><span class="erp-detail-label">Pelanggan</span><span class="erp-detail-val">' + escapeHtml(c.customerName) + '</span></div>' +
        '  <div class="erp-detail-item"><span class="erp-detail-label">Nama Berkas</span><span class="erp-detail-val cell-code">' + escapeHtml(c.boxPhotoName || '-') + '</span></div>' +
        '</div>' +
        '<div class="erp-photo-preview-box">' +
        '  <img src="' + c.boxPhotoDataUrl + '" alt="Foto Kardus Garansi" class="erp-preview-img" style="max-height:360px;" />' +
        '</div>';
      modal.classList.add('modal-open');
    },

    updateClaimStatus: function (claimId, newStatus) {
      var db = window.NPP_ERP_DATA;
      var c = (db.warrantyClaims || []).find(function (item) { return item.id === claimId; });
      if (!c) return;
      c.status = newStatus;
      saveDatabase(db);
      addAuditLog('WARRANTY_CLAIM_UPDATE', claimId, 'Memperbarui status klaim garansi ' + claimId + ' menjadi: ' + newStatus);
      this.renderKPIs();
      if (this.claimsTable) this.claimsTable.render();
      showToast('Status klaim ' + claimId + ' diperbarui menjadi: ' + newStatus);
    }
  };

  /* ==========================================================================
     14D. CETAK SURAT GARANSI RESMI (internal/warranty-print.html)
     ========================================================================== */
  var WarrantyPrintPageController = {
    init: function () {
      if (!document.getElementById('erpWarrantyPrintPage')) return;
      ensureDataSchema(window.NPP_ERP_DATA);
      var db = window.NPP_ERP_DATA;
      var params = new URLSearchParams(window.location.search);
      var wId = params.get('id');
      var container = document.getElementById('warrantyPrintContainer');
      if (!container) return;

      var w = (db.warranties || []).find(function (item) { return item.id === wId; });
      if (!w) {
        container.innerHTML = '<p>Dokumen Surat Garansi tidak ditemukan.</p><a href="warranty.html" class="btn-erp btn-erp-primary">Kembali</a>';
        return;
      }

      var cust = (db.customers || []).find(function (c) { return c.id === w.customerId || c.name === w.customerName; }) || {};
      var prod = (db.inventory || []).find(function (p) { return p.sku === w.sku; }) || {};
      var dimStr = prod.dimLength ? (prod.dimLength + ' × ' + prod.dimWidth + ' × ' + prod.dimHeight + ' mm') : '-';

      container.innerHTML =
        '<div class="erp-official-doc">' +
        '  <div class="erp-doc-header">' +
        '    <div class="erp-doc-brand">' +
        '      <div>' +
        '        <div class="erp-doc-company-name">PT NUSANTARA PUNCAK PERKASA</div>' +
        '        <div class="erp-doc-company-info">Solusi Daya Industri B2B Terpadu: Battery, UPS, Stabilizer, Inverter &amp; Solar Panel</div>' +
        '        <div class="erp-doc-company-info">' + escapeHtml(db.meta.address) + ' • NPWP: ' + escapeHtml(db.meta.npwp) + '</div>' +
        '      </div>' +
        '    </div>' +
        '    <div class="erp-doc-title-block">' +
        '      <div class="erp-doc-title">SURAT GARANSI RESMI</div>' +
        '      <div class="erp-doc-number">' + escapeHtml(w.id) + '</div>' +
        '      <div class="cell-subtext">Berlaku: ' + escapeHtml(w.startDate) + ' s/d ' + escapeHtml(w.endDate) + '</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-meta-grid">' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Pemegang Garansi (PT):</span><strong class="erp-doc-meta-val">' + escapeHtml(w.customerName) + '</strong></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Alamat Pemasangan:</span><span class="erp-doc-meta-val">' + escapeHtml(cust.address || 'Kawasan Industri B2B') + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">PIC Pelanggan:</span><span class="erp-doc-meta-val">' + escapeHtml(cust.pic || '-') + '</span></div>' +
        '    </div>' +
        '    <div class="erp-doc-meta-col">' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Ref. Surat Jalan (Tgl Mulai):</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(w.refDeliveryId) + ' (' + escapeHtml(w.startDate) + ')</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Ref. PO Pelanggan (SO):</span><span class="erp-doc-meta-val cell-code">' + escapeHtml(w.orderId) + '</span></div>' +
        '      <div class="erp-doc-meta-row"><span class="erp-doc-meta-label">Masa Perlindungan:</span><strong>' + (w.durationMonths || 12) + ' Bulan</strong></div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="erp-doc-table-wrap">' +
        '    <table class="erp-doc-table">' +
        '      <thead>' +
        '        <tr>' +
        '          <th style="width:130px;">Kode SKU</th>' +
        '          <th>Nama Produk &amp; Spesifikasi</th>' +
        '          <th style="width:90px; text-align:center;">Qty</th>' +
        '          <th style="width:100px; text-align:center;">Kode Tahun</th>' +
        '          <th style="width:180px;">Nomor Segel Resmi</th>' +
        '        </tr>' +
        '      </thead>' +
        '      <tbody>' +
        '        <tr>' +
        '          <td><strong>' + escapeHtml(w.sku) + '</strong></td>' +
        '          <td><strong>' + escapeHtml(w.productName) + '</strong><br><span class="cell-subtext-sm">Dimensi: ' + escapeHtml(dimStr) + ' • ' + (prod.voltageVolt || '-') + 'V / ' + (prod.capacityAh || '-') + 'Ah</span></td>' +
        '          <td style="text-align:center; font-weight:700;">' + w.qty + ' ' + escapeHtml(w.unit || 'Unit') + '</td>' +
        '          <td style="text-align:center; font-weight:700;">' + escapeHtml(w.yearCode) + '</td>' +
        '          <td><span class="cell-code">' + escapeHtml(w.sealNumber) + '</span></td>' +
        '        </tr>' +
        '      </tbody>' +
        '    </table>' +
        '  </div>' +
        '  <div class="erp-warranty-terms">' +
        '    <strong>Ketentuan Klaim Garansi Resmi PT Nusantara Puncak Perkasa:</strong>' +
        '    <ol>' +
        '      <li>Masa garansi berlaku efektif terhitung sejak tanggal penerbitan Surat Jalan resmi (' + escapeHtml(w.startDate) + ') hingga ' + escapeHtml(w.endDate) + '.</li>' +
        '      <li>Pengajuan klaim WAJIB menyertakan foto jelas kardus kemasan asli unit &amp; label Nomor Segel / Kode Tahun yang masih utuh.</li>' +
        '      <li>Garansi tidak berlaku apabila segel rusak/dibongkar sepihak, kesalahan instalasi kelistrikan di luar spesifikasi, atau bencana alam.</li>' +
        '    </ol>' +
        '  </div>' +
        '  <div class="erp-doc-signatures-2">' +
        '    <div class="erp-signature-box"><div class="erp-signature-role">Diterima Oleh (Pelanggan B2B)</div><div class="erp-signature-space"></div><div class="erp-signature-signer">' + escapeHtml(w.customerName) + '<br><span class="cell-subtext-sm">(Tanda Tangan &amp; Cap Perusahaan)</span></div></div>' +
        '    <div class="erp-signature-box"><div class="erp-signature-role">Penanggung Jawab Garansi PT NPP</div><div class="erp-signature-space"><div class="erp-doc-digital-stamp">PT NPP<br>WARRANTY<br>OFFICIAL</div></div><div class="erp-signature-signer">Raja Daffa / Budi Santoso<br><span class="cell-subtext-sm">Technical &amp; Warehouse Assurance</span></div></div>' +
        '  </div>' +
        '</div>';
    }
  };

  /* ==========================================================================
     14B. USERS CONTROLLER (MANAJEMEN PENGGUNA & RBAC)
     ========================================================================== */
  var UsersController = {
    table: null,

    init: function () {
      if (!document.getElementById('usersTableBody')) return;
      this.syncUsersRBAC();
      this.renderUsersKPIs();
      this.initUsersTable();

      var self = this;
      RoleManager.onChange(function () {
        self.syncUsersRBAC();
        self.renderUsersKPIs();
        if (self.table) self.table.render();
      });
    },

    syncUsersRBAC: function () {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var btnAdd = document.getElementById('btnOpenAddUser');
      var canManage = Boolean(roleCfg.canManageRoles || roleCfg.code === 'Super Admin' || roleCfg.code === 'Administrator');

      if (btnAdd) {
        btnAdd.classList.toggle('erp-hidden', !canManage);
      }
    },

    renderUsersKPIs: function () {
      var db = window.NPP_ERP_DATA;
      var users = db.users || [];
      var superAdmins = users.filter(function (u) { return u.role === 'Super Admin'; }).length;
      var operasionals = users.filter(function (u) { return u.role === 'Operasional'; }).length;
      var finances = users.filter(function (u) { return u.role === 'Finance'; }).length;

      var kpiTotal = document.getElementById('kpiTotalUsers');
      var kpiAdmins = document.getElementById('kpiSuperAdminCount');
      var kpiOps = document.getElementById('kpiOperasionalCount');
      var kpiFin = document.getElementById('kpiFinanceCount');

      if (kpiTotal) kpiTotal.textContent = users.length + ' Akun';
      if (kpiAdmins) kpiAdmins.textContent = superAdmins + ' Akun';
      if (kpiOps) kpiOps.textContent = operasionals + ' Akun';
      if (kpiFin) kpiFin.textContent = finances + ' Akun';
    },

    initUsersTable: function () {
      var self = this;
      this.table = new TableEngine({
        tbodyId: 'usersTableBody',
        paginationId: 'usersPagination',
        searchInputId: 'usersSearchInput',
        pageSizeSelectId: 'usersPageSize',
        defaultPageSize: 10,
        colSpan: 7,
        filters: [
          {
            selectId: 'usersFilterRole',
            match: function (item, val) {
              return !val || val === 'ALL' || item.role === val;
            }
          },
          {
            selectId: 'usersFilterStatus',
            match: function (item, val) {
              return !val || val === 'ALL' || item.status === val;
            }
          }
        ],
        searchFn: function (user, q) {
          var text = [
            user.id,
            user.name,
            user.title,
            user.email,
            user.role,
            user.phone,
            user.status
          ].join(' ').toLowerCase();
          return text.indexOf(q.toLowerCase()) !== -1;
        },
        getData: function () {
          return window.NPP_ERP_DATA.users || [];
        },
        renderRow: function (u) {
          var roleCfg = RoleManager.getCurrentRoleConfig();
          var canManage = Boolean(roleCfg.canManageRoles || roleCfg.code === 'Super Admin' || roleCfg.code === 'Administrator');

          var roleBadgeClass = 'badge-neutral';
          if (u.role === 'Super Admin') roleBadgeClass = 'badge-info';
          else if (u.role === 'Finance') roleBadgeClass = 'badge-warning';

          var actionHtml = canManage
            ? '<div class="erp-action-btns">' +
                '<a href="users-create.html?id=' + encodeURIComponent(u.id) + '" class="btn-erp btn-erp-secondary btn-erp-sm">' +
                  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>' +
                  '<span>Kelola</span>' +
                '</a>' +
                '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-delete-user="' + escapeHtml(u.id) + '">' +
                  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>' +
                  '<span>Hapus</span>' +
                '</button>' +
              '</div>'
            : '<span class="cell-subtext">Read-Only</span>';

          return (
            '<tr>' +
            '<td><span class="cell-code">' + escapeHtml(u.id) + '</span></td>' +
            '<td><span class="cell-client">' + escapeHtml(u.name) + '</span><span class="cell-subtext">' + escapeHtml(u.title || u.notes || '-') + '</span></td>' +
            '<td><div>' + escapeHtml(u.email) + '</div><span class="cell-subtext">' + escapeHtml(u.phone || '-') + '</span></td>' +
            '<td><span class="badge-status ' + roleBadgeClass + '">' + escapeHtml(u.role) + '</span></td>' +
            '<td>' + renderStatusBadge(u.status) + '</td>' +
            '<td><span class="cell-subtext">' + escapeHtml(u.lastLogin || '-') + '</span></td>' +
            '<td>' + actionHtml + '</td>' +
            '</tr>'
          );
        },
        onAfterRender: function () {
          var tbody = document.getElementById('usersTableBody');
          if (!tbody) return;
          tbody.querySelectorAll('[data-delete-user]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              var uid = btn.getAttribute('data-delete-user');
              self.deleteUser(uid);
            });
          });
        }
      });
      this.table.render();
    },

    deleteUser: function (userId) {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      var canManage = Boolean(roleCfg.canManageRoles || roleCfg.code === 'Super Admin' || roleCfg.code === 'Administrator');
      if (!canManage) {
        showToast('Akses ditolak: Hanya Super Admin yang berhak menghapus pengguna.');
        return;
      }

      var db = window.NPP_ERP_DATA;
      var users = db.users || [];
      var target = users.find(function (u) { return u.id === userId; });
      if (!target) return;

      var self = this;
      showConfirmAlert({
        type: 'danger',
        title: 'Hapus Pengguna ' + target.name,
        message: 'Apakah Anda yakin ingin menghapus akun ' + target.name + ' (' + target.id + ' • ' + target.role + ') dari sistem?',
        confirmText: 'Hapus Pengguna',
        confirmClass: 'btn-erp-danger',
        onConfirm: function () {
          db.users = (db.users || []).filter(function (u) { return u.id !== userId; });
          saveDatabase(db);
          addAuditLog('DELETE_USER', target.id, 'Menghapus akun pengguna: ' + target.name + ' (' + target.role + ')');
          self.renderUsersKPIs();
          if (self.table) self.table.render();
          showToast('Pengguna ' + target.name + ' berhasil dihapus.');
        }
      });
    }
  };

  var UsersCreatePageController = {
    init: function () {
      var form = document.getElementById('formUserPage');
      if (!form) return;

      var db = window.NPP_ERP_DATA;
      db.users = db.users || [];

      var params = new URLSearchParams(window.location.search);
      var editId = params.get('id');
      var headingEl = document.getElementById('userFormHeading');
      var saveBtn = document.getElementById('btnSaveUser');
      var deleteBtn = document.getElementById('btnDeleteUserPage');

      var existingUser = null;
      if (editId) {
        existingUser = db.users.find(function (u) { return u.id === editId; });
      }

      if (existingUser) {
        document.getElementById('inpUserId').value = existingUser.id;
        document.getElementById('inpUserName').value = existingUser.name || '';
        document.getElementById('inpUserTitle').value = existingUser.title || existingUser.notes || '';
        document.getElementById('inpUserEmail').value = existingUser.email || '';
        document.getElementById('inpUserPhone').value = existingUser.phone || '';
        document.getElementById('inpUserRole').value = existingUser.role || 'Operasional';
        document.getElementById('inpUserStatus').value = existingUser.status || 'Aktif';

        if (headingEl) headingEl.textContent = 'Kelola Pengguna — ' + existingUser.name;
        if (saveBtn) saveBtn.textContent = 'Simpan Perubahan';

        if (deleteBtn) {
          deleteBtn.classList.remove('erp-hidden');
          deleteBtn.addEventListener('click', function () {
            var roleCfg = RoleManager.getCurrentRoleConfig();
            var canManage = Boolean(roleCfg.canManageRoles || roleCfg.code === 'Super Admin' || roleCfg.code === 'Administrator');
            if (!canManage) {
              showToast('Akses ditolak: Hanya Super Admin yang berhak menghapus pengguna.');
              return;
            }
            showConfirmAlert({
              type: 'danger',
              title: 'Hapus Pengguna ' + existingUser.name,
              message: 'Apakah Anda yakin ingin menghapus akun ' + existingUser.name + ' (' + existingUser.id + ' • ' + existingUser.role + ') dari sistem?',
              confirmText: 'Hapus Pengguna',
              confirmClass: 'btn-erp-danger',
              onConfirm: function () {
                db.users = (db.users || []).filter(function (u) { return u.id !== existingUser.id; });
                saveDatabase(db);
                addAuditLog('DELETE_USER', existingUser.id, 'Menghapus akun pengguna: ' + existingUser.name + ' (' + existingUser.role + ')');
                showToast('Pengguna ' + existingUser.name + ' berhasil dihapus.');
                setTimeout(function () {
                  window.location.href = 'users.html';
                }, 200);
              }
            });
          });
        }
      }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var roleCfg = RoleManager.getCurrentRoleConfig();
        var canManage = Boolean(roleCfg.canManageRoles || roleCfg.code === 'Super Admin' || roleCfg.code === 'Administrator');
        if (!canManage) {
          showToast('Akses ditolak: Hanya Super Admin yang berhak mengelola data pengguna.');
          return;
        }

        var idVal = document.getElementById('inpUserId').value.trim();
        var nameVal = document.getElementById('inpUserName').value.trim();
        var titleVal = document.getElementById('inpUserTitle').value.trim();
        var emailVal = document.getElementById('inpUserEmail').value.trim();
        var phoneVal = document.getElementById('inpUserPhone').value.trim();
        var roleVal = document.getElementById('inpUserRole').value;
        var statusVal = document.getElementById('inpUserStatus').value;

        if (!nameVal || !emailVal) {
          showToast('Nama lengkap dan email perusahaan wajib diisi.');
          return;
        }

        if (idVal) {
          var target = db.users.find(function (u) { return u.id === idVal; });
          if (target) {
            var oldRole = target.role;
            var oldStatus = target.status;
            target.name = nameVal;
            target.title = titleVal;
            target.email = emailVal;
            target.phone = phoneVal;
            target.role = roleVal;
            target.status = statusVal;

            saveDatabase(db);
            addAuditLog('UPDATE_USER_ROLE', target.id, 'Memperbarui pengguna ' + target.name + ' (Peran: ' + oldRole + ' -> ' + roleVal + ', Status: ' + oldStatus + ' -> ' + statusVal + ')');
            showToast('Data pengguna ' + target.name + ' berhasil diperbarui!');
          }
        } else {
          var maxNum = db.users.reduce(function (max, u) {
            var m = String(u.id || '').match(/(\d+)$/);
            var n = m ? parseInt(m[1], 10) : 0;
            return n > max ? n : max;
          }, 0);
          var nextNum = maxNum + 1;
          var newId = 'USR-' + (nextNum < 10 ? '00' + nextNum : (nextNum < 100 ? '0' + nextNum : nextNum));

          var newUser = {
            id: newId,
            name: nameVal,
            title: titleVal,
            email: emailVal,
            phone: phoneVal || '-',
            role: roleVal,
            status: statusVal,
            lastLogin: 'Belum pernah masuk'
          };
          db.users.unshift(newUser);
          saveDatabase(db);
          addAuditLog('CREATE_USER', newId, 'Menambahkan akun pengguna baru: ' + nameVal + ' (' + roleVal + ')');
          showToast('Pengguna ' + nameVal + ' berhasil ditambahkan!');
        }

        setTimeout(function () {
          window.location.href = 'users.html';
        }, 200);
      });
    }
  };

  /* ==========================================================================
     14B. KELOLA WEB PUBLIK (CMS COMPANY PROFILE) CONTROLLER
     ========================================================================== */
  var CmsWebController = {
    data: null,
    prodTable: null,

    init: function () {
      var page = document.getElementById('erpCmsWebPage');
      if (!page) return;
      var self = this;

      this.data = this.loadStore();
      this.syncRBAC();
      RoleManager.onChange(function () {
        self.syncRBAC();
        if (self.prodTable) self.prodTable.render();
      });

      this.initTabs();
      this.populateCategoryOptions();
      this.populateMasterPullOptions();
      this.initProductsTable();
      this.bindProductModal();
      this.populateHeroAboutForm();
      this.bindHeroAboutForm();
      this.renderTestimonialsTable();
      this.bindTestimonialModal();
      this.populateContactForm();
      this.bindContactForm();
      this.bindResetDefault();
      this.updateKPIs();
    },

    loadStore: function () {
      if (window.NPP_CMS_STORE && typeof window.NPP_CMS_STORE.load === 'function') {
        return window.NPP_CMS_STORE.load();
      }
      return { hero: {}, stats: [], about: {}, testimonials: [], contact: {}, products: [] };
    },

    saveStore: function (data) {
      if (window.NPP_CMS_STORE && typeof window.NPP_CMS_STORE.save === 'function') {
        var ok = window.NPP_CMS_STORE.save(data);
        if (!ok) {
          showToast('Penyimpanan browser penuh. Gunakan gambar yang lebih kecil atau URL gambar.');
          return false;
        }
      }
      this.data = data;
      this.updateKPIs();
      return true;
    },

    isSuperAdmin: function () {
      var roleCfg = RoleManager.getCurrentRoleConfig();
      return Boolean(roleCfg.canManageRoles || roleCfg.code === 'Super Admin' || roleCfg.code === 'Administrator');
    },

    syncRBAC: function () {
      var allowed = this.isSuperAdmin();
      var lockCard = document.getElementById('cmsRbacLockCard');
      var mainContent = document.getElementById('cmsMainContent');
      if (lockCard) lockCard.classList.toggle('erp-hidden', allowed);
      if (mainContent) mainContent.classList.toggle('erp-hidden', !allowed);
    },

    resolvePreviewImg: function (src) {
      var val = String(src || '').trim();
      if (!val) return '../assets/product/RITAR.webp';
      if (/^(https?:|data:|\/|\.\.\/)/i.test(val)) return val;
      return '../' + val.replace(/^\.\//, '');
    },

    getCategoryNames: function () {
      var seen = {};
      var list = [];
      var addCat = function (name) {
        var c = String(name || '').trim();
        if (c && !seen[c]) {
          seen[c] = true;
          list.push(c);
        }
      };
      ['Battery', 'UPS', 'Stabilizer', 'Inverter', 'Solar Panel', 'Genset'].forEach(addCat);
      var erpCats = (window.NPP_ERP_DATA && window.NPP_ERP_DATA.categories) || [];
      erpCats.forEach(function (c) { addCat(c.name); });
      ((this.data && this.data.products) || []).forEach(function (p) { addCat(p.category); });
      return list;
    },

    populateCategoryOptions: function () {
      var cats = this.getCategoryNames();
      var filterEl = document.getElementById('cmsProductCatFilter');
      var modalCatEl = document.getElementById('cmsProdCategory');
      if (filterEl) {
        var curFilter = filterEl.value || 'ALL';
        filterEl.innerHTML = '<option value="ALL">Semua Kategori</option>' + cats.map(function (c) {
          return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>';
        }).join('');
        filterEl.value = curFilter;
      }
      if (modalCatEl) {
        var curModal = modalCatEl.value;
        modalCatEl.innerHTML = cats.map(function (c) {
          return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>';
        }).join('');
        if (curModal && cats.indexOf(curModal) !== -1) modalCatEl.value = curModal;
      }
    },

    populateMasterPullOptions: function () {
      var sel = document.getElementById('cmsProdMasterPull');
      if (!sel) return;
      var inv = (window.NPP_ERP_DATA && window.NPP_ERP_DATA.inventory) || [];
      sel.innerHTML = '<option value="">-- Input Manual / Pilih dari Master Gudang ERP --</option>' + inv.map(function (item) {
        return '<option value="' + escapeHtml(item.sku) + '">' +
          escapeHtml(item.sku + ' — ' + item.name + ' (' + (item.category || 'Produk') + ')') +
          '</option>';
      }).join('');
    },

    updateKPIs: function () {
      var products = (this.data && this.data.products) || [];
      var visibleCount = products.filter(function (p) { return p.visible !== false; }).length;
      var testimonials = (this.data && this.data.testimonials) || [];
      var catSet = {};
      products.forEach(function (p) { if (p.visible !== false && p.category) catSet[p.category] = true; });

      var elVis = document.getElementById('kpiCmsVisibleProducts');
      var elCat = document.getElementById('kpiCmsCategories');
      var elTesti = document.getElementById('kpiCmsTestimonials');
      var elSync = document.getElementById('kpiCmsSyncStatus');
      var elTabProd = document.getElementById('countTabCmsProducts');
      var elTabTesti = document.getElementById('countTabCmsTesti');

      if (elVis) elVis.textContent = visibleCount + ' Produk';
      if (elCat) elCat.textContent = Object.keys(catSet).length + ' Kategori';
      if (elTesti) elTesti.textContent = testimonials.length + ' Testimoni';
      if (elTabProd) elTabProd.textContent = String(products.length);
      if (elTabTesti) elTabTesti.textContent = String(testimonials.length);
      if (elSync) {
        var hasCustom = false;
        try {
          hasCustom = Boolean(window.NPP_CMS_STORE && localStorage.getItem(window.NPP_CMS_STORE.STORAGE_KEY));
        } catch (e) {}
        elSync.textContent = hasCustom ? 'Tersinkron Live' : 'Standar Default';
      }
    },

    initTabs: function () {
      var tabBtns = document.querySelectorAll('[data-cms-tab]');
      var panes = document.querySelectorAll('[data-cms-pane]');
      tabBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = btn.getAttribute('data-cms-tab');
          tabBtns.forEach(function (b) {
            b.classList.toggle('erp-tab-btn-active', b.getAttribute('data-cms-tab') === target);
          });
          panes.forEach(function (pane) {
            pane.classList.toggle('tab-pane-active', pane.getAttribute('data-cms-pane') === target);
          });
        });
      });
    },

    initProductsTable: function () {
      var self = this;
      this.prodTable = new TableEngine({
        tbodyId: 'cmsProductsTbody',
        paginationId: 'cmsProductsPagination',
        searchInputId: 'cmsProductSearch',
        pageSizeSelectId: 'cmsProductPageSize',
        defaultPageSize: 5,
        colSpan: 6,
        filters: [
          {
            selectId: 'cmsProductCatFilter',
            match: function (item, val) {
              return !val || val === 'ALL' || item.category === val;
            }
          }
        ],
        searchFn: function (item, q) {
          var hay = [item.name, item.subtitle, item.category, item.badge, item.price, item.sku].join(' ').toLowerCase();
          return hay.indexOf(q.toLowerCase()) !== -1;
        },
        getData: function () {
          return (self.data && self.data.products) || [];
        },
        renderRow: function (p) {
          var isVisible = p.visible !== false;
          var badgeStatus = isVisible
            ? '<span class="erp-badge badge-success">Tayang</span>'
            : '<span class="erp-badge badge-neutral">Disembunyikan</span>';
          var toggleLabel = isVisible ? 'Sembunyikan' : 'Tampilkan';
          var imgUrl = self.resolvePreviewImg(p.image);
          var idEsc = escapeHtml(String(p.id));

          return '<tr>' +
            '<td><img class="erp-claim-thumb" src="' + escapeHtml(imgUrl) + '" alt="' + escapeHtml(p.name) + '" /></td>' +
            '<td>' +
              '<div class="cell-primary">' + escapeHtml(p.name) + '</div>' +
              '<div class="cell-subtext">' + escapeHtml(p.subtitle) + '</div>' +
            '</td>' +
            '<td><span class="erp-badge badge-info">' + escapeHtml(p.category) + '</span></td>' +
            '<td>' +
              '<div class="cell-primary">' + escapeHtml(p.price) + '</div>' +
              '<div class="cell-subtext">' + escapeHtml(p.badge) + '</div>' +
            '</td>' +
            '<td>' + badgeStatus + '</td>' +
            '<td>' +
              '<div class="erp-action-btns">' +
                '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-cms-edit-prod="' + idEsc + '">Edit</button>' +
                '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-cms-toggle-prod="' + idEsc + '">' + toggleLabel + '</button>' +
                '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-cms-del-prod="' + idEsc + '">Hapus</button>' +
              '</div>' +
            '</td>' +
          '</tr>';
        }
      });

      var tbody = document.getElementById('cmsProductsTbody');
      if (tbody) {
        tbody.addEventListener('click', function (e) {
          var editBtn = e.target.closest('[data-cms-edit-prod]');
          if (editBtn) {
            self.openProductModal(editBtn.getAttribute('data-cms-edit-prod'));
            return;
          }
          var toggleBtn = e.target.closest('[data-cms-toggle-prod]');
          if (toggleBtn) {
            self.toggleProductVisibility(toggleBtn.getAttribute('data-cms-toggle-prod'));
            return;
          }
          var delBtn = e.target.closest('[data-cms-del-prod]');
          if (delBtn) {
            self.deleteProduct(delBtn.getAttribute('data-cms-del-prod'));
          }
        });
      }
    },

    openProductModal: function (prodId) {
      var modal = document.getElementById('modalCmsProduct');
      var titleEl = document.getElementById('cmsProductModalTitle');
      var form = document.getElementById('formCmsProduct');
      if (!modal || !form) return;

      this.populateCategoryOptions();
      form.reset();
      var fileEl = document.getElementById('cmsProdImageFile');
      if (fileEl) fileEl.value = '';

      if (prodId) {
        var prod = (this.data.products || []).find(function (p) { return String(p.id) === String(prodId); });
        if (!prod) return;
        if (titleEl) titleEl.textContent = 'Edit Produk Katalog Web';
        document.getElementById('cmsProdEditId').value = String(prod.id);
        document.getElementById('cmsProdName').value = prod.name || '';
        document.getElementById('cmsProdCategory').value = prod.category || 'Battery';
        document.getElementById('cmsProdSubtitle').value = prod.subtitle || '';
        document.getElementById('cmsProdPrice').value = prod.price || '';
        document.getElementById('cmsProdBadge').value = prod.badge || '';
        document.getElementById('cmsProdImage').value = prod.image || '';
        document.getElementById('cmsProdDesc').value = prod.description || '';
        document.getElementById('cmsProdMetric1Val').value = prod.metric1Value || '';
        document.getElementById('cmsProdMetric3Val').value = prod.metric3Value || '';
      } else {
        if (titleEl) titleEl.textContent = 'Tambah Produk Web Baru';
        document.getElementById('cmsProdEditId').value = '';
        document.getElementById('cmsProdImage').value = 'assets/product/RITAR.webp';
        document.getElementById('cmsProdPrice').value = 'Hubungi Sales';
        document.getElementById('cmsProdBadge').value = 'Ready Stock';
        document.getElementById('cmsProdMetric3Val').value = '12 Bulan Resmi NPP';
      }

      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
    },

    closeProductModal: function () {
      var modal = document.getElementById('modalCmsProduct');
      if (!modal) return;
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    },

    bindProductModal: function () {
      var self = this;
      var openBtn = document.getElementById('btnOpenAddCmsProduct');
      var closeBtn = document.getElementById('btnCloseCmsProdModal');
      var cancelBtn = document.getElementById('btnCancelCmsProdModal');
      var modal = document.getElementById('modalCmsProduct');
      var pullEl = document.getElementById('cmsProdMasterPull');
      var fileEl = document.getElementById('cmsProdImageFile');
      var form = document.getElementById('formCmsProduct');

      if (openBtn) openBtn.addEventListener('click', function () { self.openProductModal(null); });
      if (closeBtn) closeBtn.addEventListener('click', function () { self.closeProductModal(); });
      if (cancelBtn) cancelBtn.addEventListener('click', function () { self.closeProductModal(); });
      if (modal) {
        modal.addEventListener('click', function (e) {
          if (e.target === modal) self.closeProductModal();
        });
      }

      if (pullEl) {
        pullEl.addEventListener('change', function () {
          var sku = pullEl.value;
          if (!sku) return;
          var inv = ((window.NPP_ERP_DATA && window.NPP_ERP_DATA.inventory) || []).find(function (item) {
            return item.sku === sku;
          });
          if (!inv) return;
          document.getElementById('cmsProdName').value = inv.name || '';
          var catSel = document.getElementById('cmsProdCategory');
          if (catSel && inv.category) {
            var exists = Array.prototype.some.call(catSel.options, function (opt) { return opt.value === inv.category; });
            if (!exists) {
              var opt = document.createElement('option');
              opt.value = inv.category;
              opt.textContent = inv.category;
              catSel.appendChild(opt);
            }
            catSel.value = inv.category;
          }
          document.getElementById('cmsProdSubtitle').value = (inv.subCategory ? inv.subCategory + ' • ' : '') + 'Solusi Daya B2B Resmi PT NPP';
          document.getElementById('cmsProdPrice').value = inv.sellPrice > 0 ? formatRupiah(inv.sellPrice) : 'Hubungi Sales';
          document.getElementById('cmsProdBadge').value = inv.subCategory || inv.category || 'Ready Stock';

          var specsParts = [];
          if (inv.specVolt) specsParts.push(inv.specVolt + 'V');
          if (inv.specAh) specsParts.push(inv.specAh + 'Ah');
          if (inv.specKva) specsParts.push(inv.specKva + ' kVA');
          document.getElementById('cmsProdMetric1Val').value = specsParts.length ? specsParts.join(' / ') : 'Standar Industri';
          document.getElementById('cmsProdMetric3Val').value = '12 Bulan Resmi NPP';

          var dimText = (inv.dimP && inv.dimL && inv.dimT)
            ? ' Dimensi unit ' + inv.dimP + ' x ' + inv.dimL + ' x ' + inv.dimT + ' mm.'
            : '';
          document.getElementById('cmsProdDesc').value = inv.name + ' kategori ' + (inv.category || 'Industri') +
            ' dengan jaminan kualitas B2B dan dukungan purna jual resmi PT Nusantara Puncak Perkasa.' + dimText;
        });
      }

      if (fileEl) {
        fileEl.addEventListener('change', function () {
          var file = fileEl.files && fileEl.files[0];
          if (!file) return;
          var reader = new FileReader();
          reader.onload = function (ev) {
            var dataUrl = ev.target && ev.target.result;
            if (!dataUrl) return;
            var img = new Image();
            img.onload = function () {
              try {
                var maxDim = 800;
                var w = img.width;
                var h = img.height;
                if (w > maxDim || h > maxDim) {
                  var ratio = Math.min(maxDim / w, maxDim / h);
                  w = Math.round(w * ratio);
                  h = Math.round(h * ratio);
                }
                var canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                var ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);
                var compressed = canvas.toDataURL('image/webp', 0.82);
                document.getElementById('cmsProdImage').value = compressed;
              } catch (err) {
                document.getElementById('cmsProdImage').value = dataUrl;
              }
            };
            img.onerror = function () {
              document.getElementById('cmsProdImage').value = dataUrl;
            };
            img.src = dataUrl;
          };
          reader.readAsDataURL(file);
        });
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          if (!self.isSuperAdmin()) {
            showToast('Akses ditolak: Hanya Super Admin yang dapat mengubah web publik.');
            return;
          }
          var editId = document.getElementById('cmsProdEditId').value.trim();
          var name = document.getElementById('cmsProdName').value.trim();
          var category = document.getElementById('cmsProdCategory').value.trim() || 'Battery';
          var subtitle = document.getElementById('cmsProdSubtitle').value.trim();
          var price = document.getElementById('cmsProdPrice').value.trim() || 'Hubungi Sales';
          var badge = document.getElementById('cmsProdBadge').value.trim() || 'NPP Official';
          var image = document.getElementById('cmsProdImage').value.trim() || 'assets/product/RITAR.webp';
          var description = document.getElementById('cmsProdDesc').value.trim();
          var m1 = document.getElementById('cmsProdMetric1Val').value.trim() || '-';
          var m3 = document.getElementById('cmsProdMetric3Val').value.trim() || '12 Bulan Resmi NPP';

          if (!name || !subtitle || !description) {
            showToast('Nama produk, subjudul, dan deskripsi wajib diisi.');
            return;
          }

          var products = self.data.products || [];
          if (editId) {
            var idx = products.findIndex(function (p) { return String(p.id) === String(editId); });
            if (idx !== -1) {
              var existing = products[idx];
              products[idx] = Object.assign({}, existing, {
                name: name,
                category: category,
                subtitle: subtitle,
                price: price,
                badge: badge,
                image: image,
                gallery: existing.gallery && existing.gallery.length ? [image].concat(existing.gallery.slice(1)) : [image],
                description: description,
                metric1Value: m1,
                metric3Value: m3
              });
              addAuditLog('CMS_UPDATE_PRODUCT', editId, 'Memperbarui produk web publik: ' + name);
            }
          } else {
            var maxId = products.reduce(function (m, p) {
              var num = parseInt(p.id, 10);
              return (!isNaN(num) && num > m) ? num : m;
            }, 0);
            var newId = String(maxId + 1);
            var pullSku = pullEl ? pullEl.value : '';
            products.push({
              id: newId,
              sku: pullSku || ('WEB-PROD-' + newId),
              name: name,
              subtitle: subtitle,
              category: category,
              price: price,
              priceNote: 'Penawaran Formal B2B',
              badge: badge,
              detailBadge: 'Ready Stock • Gudang Pusat',
              image: image,
              gallery: [image],
              description: description,
              rating: '5.0',
              reviewsCount: 18,
              unitOverview: [
                'Didistribusikan resmi oleh PT Nusantara Puncak Perkasa',
                'Dukungan garansi & komisioning teknisi B2B bersertifikat'
              ],
              metric1Label: 'Tegangan / Kapasitas',
              metric1Value: m1,
              metric1Sub: 'Standar Industri',
              metric2Label: 'Efisiensi Sistem',
              metric2Value: 'High Reliability',
              metric2Sub: 'Continuous Duty',
              metric3Label: 'Garansi',
              metric3Value: m3,
              metric3Sub: 'Garansi Distributor Resmi',
              metric4Label: 'Aplikasi',
              metric4Value: 'Industri & B2B',
              metric4Sub: 'Data Center / Pabrik / Telco',
              modCategories: [],
              specs: {
                engine: [
                  { label: 'Kategori Sistem', val: category },
                  { label: 'Kapasitas / Rating', val: m1 },
                  { label: 'Masa Garansi', val: m3 }
                ],
                chassis: [],
                dimensions: []
              },
              visible: true
            });
            addAuditLog('CMS_ADD_PRODUCT', newId, 'Menambahkan produk baru ke web publik: ' + name);
          }

          self.data.products = products;
          if (self.saveStore(self.data)) {
            self.populateCategoryOptions();
            if (self.prodTable) self.prodTable.render();
            self.closeProductModal();
            showToast('Produk katalog web berhasil disimpan dan disinkronkan!');
          }
        });
      }
    },

    toggleProductVisibility: function (prodId) {
      if (!this.isSuperAdmin()) {
        showToast('Akses ditolak: Hanya Super Admin yang dapat mengubah web publik.');
        return;
      }
      var target = (this.data.products || []).find(function (p) { return String(p.id) === String(prodId); });
      if (!target) return;
      target.visible = target.visible === false ? true : false;
      if (this.saveStore(this.data)) {
        if (this.prodTable) this.prodTable.render();
        showToast((target.visible ? 'Menampilkan ' : 'Menyembunyikan ') + target.name + ' di web publik.');
      }
    },

    deleteProduct: function (prodId) {
      var self = this;
      if (!this.isSuperAdmin()) {
        showToast('Akses ditolak: Hanya Super Admin yang dapat mengubah web publik.');
        return;
      }
      var target = (this.data.products || []).find(function (p) { return String(p.id) === String(prodId); });
      if (!target) return;
      showConfirmAlert({
        type: 'danger',
        title: 'Hapus Produk dari Web Publik?',
        desc: 'Produk "' + target.name + '" akan dihapus dari katalog company profile publik (data SKU di Master Gudang ERP tetap aman).',
        confirmLabel: 'Hapus Produk Web',
        onConfirm: function () {
          self.data.products = (self.data.products || []).filter(function (p) {
            return String(p.id) !== String(prodId);
          });
          if (self.saveStore(self.data)) {
            addAuditLog('CMS_DELETE_PRODUCT', prodId, 'Menghapus produk web publik: ' + target.name);
            self.populateCategoryOptions();
            if (self.prodTable) self.prodTable.render();
            showToast('Produk berhasil dihapus dari web publik.');
          }
        }
      });
    },

    populateHeroAboutForm: function () {
      var h = (this.data && this.data.hero) || {};
      var stats = (this.data && this.data.stats) || [];
      var a = (this.data && this.data.about) || {};
      var setVal = function (id, val) {
        var el = document.getElementById(id);
        if (el) el.value = val || '';
      };

      setVal('cmsHeroLine1', h.titleLine1);
      setVal('cmsHeroHighlight', h.titleHighlight);
      setVal('cmsHeroLine2', h.titleLine2);
      setVal('cmsHeroSubtitle', h.subtitle);
      setVal('cmsHeroMainImg', h.mainImage);
      setVal('cmsHeroSideImg', h.sideImage);
      setVal('cmsHeroRatingTitle', h.ratingTitle);
      setVal('cmsHeroRatingSub', h.ratingSub);
      setVal('cmsHl1Title', h.highlight1Title);
      setVal('cmsHl1Meta', h.highlight1Meta);
      setVal('cmsHl2Title', h.highlight2Title);
      setVal('cmsHl2Meta', h.highlight2Meta);

      setVal('cmsStat1Num', stats[0] && stats[0].number);
      setVal('cmsStat1Desc', stats[0] && stats[0].desc);
      setVal('cmsStat2Num', stats[1] && stats[1].number);
      setVal('cmsStat2Desc', stats[1] && stats[1].desc);
      setVal('cmsStat3Num', stats[2] && stats[2].number);
      setVal('cmsStat3Desc', stats[2] && stats[2].desc);

      setVal('cmsAboutHeading', a.heading);
      setVal('cmsAboutDesc', a.desc);
      setVal('cmsAboutImg', a.mainImage);
    },

    bindHeroAboutForm: function () {
      var self = this;
      var form = document.getElementById('formCmsHeroAbout');
      if (!form) return;

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!self.isSuperAdmin()) {
          showToast('Akses ditolak: Hanya Super Admin yang dapat mengubah web publik.');
          return;
        }
        var getVal = function (id) {
          var el = document.getElementById(id);
          return el ? el.value.trim() : '';
        };

        self.data.hero = Object.assign({}, self.data.hero || {}, {
          titleLine1: getVal('cmsHeroLine1'),
          titleHighlight: getVal('cmsHeroHighlight'),
          titleLine2: getVal('cmsHeroLine2'),
          subtitle: getVal('cmsHeroSubtitle'),
          mainImage: getVal('cmsHeroMainImg'),
          sideImage: getVal('cmsHeroSideImg'),
          ratingTitle: getVal('cmsHeroRatingTitle'),
          ratingSub: getVal('cmsHeroRatingSub'),
          highlight1Title: getVal('cmsHl1Title'),
          highlight1Meta: getVal('cmsHl1Meta'),
          highlight2Title: getVal('cmsHl2Title'),
          highlight2Meta: getVal('cmsHl2Meta')
        });

        self.data.stats = [
          { number: getVal('cmsStat1Num') || '10.000+', desc: getVal('cmsStat1Desc') },
          { number: getVal('cmsStat2Num') || '250+', desc: getVal('cmsStat2Desc') },
          { number: getVal('cmsStat3Num') || '99.98%', desc: getVal('cmsStat3Desc') }
        ];

        self.data.about = Object.assign({}, self.data.about || {}, {
          heading: getVal('cmsAboutHeading'),
          desc: getVal('cmsAboutDesc'),
          mainImage: getVal('cmsAboutImg')
        });

        if (self.saveStore(self.data)) {
          addAuditLog('CMS_UPDATE_HERO_ABOUT', 'HERO_ABOUT', 'Memperbarui Hero, Statistik, & Profil pada web publik');
          showToast('Konten Hero, Statistik & Profil berhasil diperbarui!');
        }
      });
    },

    renderTestimonialsTable: function () {
      var tbody = document.getElementById('cmsTestimonialsTbody');
      if (!tbody) return;
      var list = (this.data && this.data.testimonials) || [];
      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="4" class="erp-empty-cell">Belum ada testimoni klien.</td></tr>';
        return;
      }

      tbody.innerHTML = list.map(function (t) {
        var avatar = t.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&fm=webp&w=120&q=80';
        var idEsc = escapeHtml(t.id);
        return '<tr>' +
          '<td><img class="erp-claim-thumb" src="' + escapeHtml(avatar) + '" alt="' + escapeHtml(t.name) + '" /></td>' +
          '<td>' +
            '<div class="cell-primary">' + escapeHtml(t.name) + '</div>' +
            '<div class="cell-subtext">' + escapeHtml(t.role) + '</div>' +
          '</td>' +
          '<td><div class="cell-subtext">"' + escapeHtml(t.quote) + '"</div></td>' +
          '<td>' +
            '<div class="erp-action-btns">' +
              '<button type="button" class="btn-erp btn-erp-secondary btn-erp-sm" data-cms-edit-testi="' + idEsc + '">Edit</button>' +
              '<button type="button" class="btn-erp btn-erp-danger btn-erp-sm" data-cms-del-testi="' + idEsc + '">Hapus</button>' +
            '</div>' +
          '</td>' +
        '</tr>';
      }).join('');
      syncResponsiveTableLabels(document);
    },

    openTestimonialModal: function (testiId) {
      var modal = document.getElementById('modalCmsTestimonial');
      var titleEl = document.getElementById('cmsTestiModalTitle');
      var form = document.getElementById('formCmsTestimonial');
      if (!modal || !form) return;

      form.reset();
      if (testiId) {
        var target = (this.data.testimonials || []).find(function (t) { return t.id === testiId; });
        if (!target) return;
        if (titleEl) titleEl.textContent = 'Edit Testimoni Klien';
        document.getElementById('cmsTestiEditId').value = target.id;
        document.getElementById('cmsTestiName').value = target.name || '';
        document.getElementById('cmsTestiRole').value = target.role || '';
        document.getElementById('cmsTestiAvatar').value = target.avatar || '';
        document.getElementById('cmsTestiQuote').value = target.quote || '';
      } else {
        if (titleEl) titleEl.textContent = 'Tambah Testimoni Klien';
        document.getElementById('cmsTestiEditId').value = '';
        document.getElementById('cmsTestiAvatar').value = 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&fm=webp&w=120&q=80';
      }

      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
    },

    closeTestimonialModal: function () {
      var modal = document.getElementById('modalCmsTestimonial');
      if (!modal) return;
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    },

    bindTestimonialModal: function () {
      var self = this;
      var openBtn = document.getElementById('btnOpenAddCmsTesti');
      var closeBtn = document.getElementById('btnCloseCmsTestiModal');
      var cancelBtn = document.getElementById('btnCancelCmsTestiModal');
      var modal = document.getElementById('modalCmsTestimonial');
      var tbody = document.getElementById('cmsTestimonialsTbody');
      var form = document.getElementById('formCmsTestimonial');

      if (openBtn) openBtn.addEventListener('click', function () { self.openTestimonialModal(null); });
      if (closeBtn) closeBtn.addEventListener('click', function () { self.closeTestimonialModal(); });
      if (cancelBtn) cancelBtn.addEventListener('click', function () { self.closeTestimonialModal(); });
      if (modal) {
        modal.addEventListener('click', function (e) {
          if (e.target === modal) self.closeTestimonialModal();
        });
      }

      if (tbody) {
        tbody.addEventListener('click', function (e) {
          var editBtn = e.target.closest('[data-cms-edit-testi]');
          if (editBtn) {
            self.openTestimonialModal(editBtn.getAttribute('data-cms-edit-testi'));
            return;
          }
          var delBtn = e.target.closest('[data-cms-del-testi]');
          if (delBtn) {
            self.deleteTestimonial(delBtn.getAttribute('data-cms-del-testi'));
          }
        });
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          if (!self.isSuperAdmin()) {
            showToast('Akses ditolak: Hanya Super Admin yang dapat mengubah web publik.');
            return;
          }
          var editId = document.getElementById('cmsTestiEditId').value.trim();
          var name = document.getElementById('cmsTestiName').value.trim();
          var role = document.getElementById('cmsTestiRole').value.trim();
          var avatar = document.getElementById('cmsTestiAvatar').value.trim() ||
            'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&fm=webp&w=120&q=80';
          var quote = document.getElementById('cmsTestiQuote').value.trim();

          if (!name || !role || !quote) {
            showToast('Nama, jabatan/PT, dan kutipan testimoni wajib diisi.');
            return;
          }

          var list = self.data.testimonials || [];
          if (editId) {
            var idx = list.findIndex(function (t) { return t.id === editId; });
            if (idx !== -1) {
              list[idx] = { id: editId, name: name, role: role, avatar: avatar, quote: quote };
              addAuditLog('CMS_UPDATE_TESTIMONIAL', editId, 'Memperbarui testimoni klien: ' + name);
            }
          } else {
            var newId = 'TESTI-' + String(Date.now()).slice(-4);
            list.push({ id: newId, name: name, role: role, avatar: avatar, quote: quote });
            addAuditLog('CMS_ADD_TESTIMONIAL', newId, 'Menambahkan testimoni klien baru: ' + name);
          }

          self.data.testimonials = list;
          if (self.saveStore(self.data)) {
            self.renderTestimonialsTable();
            self.closeTestimonialModal();
            showToast('Testimoni klien berhasil disimpan!');
          }
        });
      }
    },

    deleteTestimonial: function (testiId) {
      var self = this;
      if (!this.isSuperAdmin()) {
        showToast('Akses ditolak: Hanya Super Admin yang dapat mengubah web publik.');
        return;
      }
      var target = (this.data.testimonials || []).find(function (t) { return t.id === testiId; });
      if (!target) return;
      showConfirmAlert({
        type: 'danger',
        title: 'Hapus Testimoni Klien?',
        desc: 'Testimoni dari "' + target.name + '" akan dihapus dari halaman company profile publik.',
        confirmLabel: 'Hapus Testimoni',
        onConfirm: function () {
          self.data.testimonials = (self.data.testimonials || []).filter(function (t) { return t.id !== testiId; });
          if (self.saveStore(self.data)) {
            addAuditLog('CMS_DELETE_TESTIMONIAL', testiId, 'Menghapus testimoni klien: ' + target.name);
            self.renderTestimonialsTable();
            showToast('Testimoni klien berhasil dihapus.');
          }
        }
      });
    },

    populateContactForm: function () {
      var c = (this.data && this.data.contact) || {};
      var setVal = function (id, val) {
        var el = document.getElementById(id);
        if (el) el.value = val || '';
      };
      setVal('cmsWaNumber', c.waNumber);
      setVal('cmsWaDisplay', c.waDisplay);
      setVal('cmsContactEmail', c.email);
      setVal('cmsMapsUrl', c.mapsUrl);
      setVal('cmsWaDefaultText', c.waDefaultText);
      setVal('cmsContactAddress', c.address);
      setVal('cmsDockTitle', c.dockTitle);
      setVal('cmsDockSub', c.dockSub);
    },

    bindContactForm: function () {
      var self = this;
      var form = document.getElementById('formCmsContact');
      if (!form) return;

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!self.isSuperAdmin()) {
          showToast('Akses ditolak: Hanya Super Admin yang dapat mengubah web publik.');
          return;
        }
        var getVal = function (id) {
          var el = document.getElementById(id);
          return el ? el.value.trim() : '';
        };
        var rawWa = getVal('cmsWaNumber');
        var waDigits = window.NPP_CMS_STORE && window.NPP_CMS_STORE.normalizeWaDigits
          ? window.NPP_CMS_STORE.normalizeWaDigits(rawWa)
          : rawWa.replace(/[^0-9]/g, '');

        self.data.contact = {
          waNumber: waDigits,
          waDisplay: getVal('cmsWaDisplay') || waDigits,
          email: getVal('cmsContactEmail'),
          mapsUrl: getVal('cmsMapsUrl'),
          waDefaultText: getVal('cmsWaDefaultText'),
          address: getVal('cmsContactAddress'),
          dockTitle: getVal('cmsDockTitle'),
          dockSub: getVal('cmsDockSub')
        };

        var waEl = document.getElementById('cmsWaNumber');
        if (waEl) waEl.value = waDigits;

        if (self.saveStore(self.data)) {
          addAuditLog('CMS_UPDATE_CONTACT', 'CONTACT_WA', 'Memperbarui kontak resmi & WhatsApp web publik (' + waDigits + ')');
          showToast('Kontak resmi, alamat & link WhatsApp berhasil disinkronkan!');
        }
      });
    },

    bindResetDefault: function () {
      var self = this;
      var btn = document.getElementById('btnResetCmsDefault');
      if (!btn) return;
      btn.addEventListener('click', function () {
        if (!self.isSuperAdmin()) {
          showToast('Akses ditolak: Hanya Super Admin yang dapat mereset web publik.');
          return;
        }
        showConfirmAlert({
          type: 'warning',
          title: 'Reset Konten Web ke Standar Default?',
          desc: 'Seluruh perubahan katalog, hero, testimoni, dan kontak di CMS akan dikembalikan ke konten bawaan PT NPP.',
          confirmLabel: 'Ya, Reset Default',
          onConfirm: function () {
            if (window.NPP_CMS_STORE && typeof window.NPP_CMS_STORE.reset === 'function') {
              self.data = window.NPP_CMS_STORE.reset();
            }
            self.populateCategoryOptions();
            if (self.prodTable) self.prodTable.render();
            self.populateHeroAboutForm();
            self.renderTestimonialsTable();
            self.populateContactForm();
            self.updateKPIs();
            addAuditLog('CMS_RESET_DEFAULT', 'PUBLIC_CMS', 'Mengembalikan seluruh konten web publik ke standar default');
            showToast('Konten web publik dikembalikan ke standar default.');
          }
        });
      });
    }
  };

  /* ==========================================================================
     15. EKSPOR API GLOBAL & AUTO-INIT SAAT DOM READY
     ========================================================================== */
  window.NPP_ERP = {
    ROLE_CONFIG: ROLE_CONFIG,
    RoleManager: RoleManager,
    TableEngine: TableEngine,
    DashboardController: DashboardController,
    OrdersController: OrdersController,
    MasterDataController: MasterDataController,
    InventoryController: InventoryController,
    ProcurementController: ProcurementController,
    DeliveryController: DeliveryController,
    BillingController: BillingController,
    OpxIncomeController: OpxIncomeController,
    CustomerRevenueController: CustomerRevenueController,
    WarrantyController: WarrantyController,
    WarrantyPrintPageController: WarrantyPrintPageController,
    ArchiveController: ArchiveController,
    UsersController: UsersController,
    CmsWebController: CmsWebController,
    UsersCreatePageController: UsersCreatePageController,
    OrderCreatePageController: OrderCreatePageController,
    OrderDetailPageController: OrderDetailPageController,
    MasterCustomerCreatePageController: MasterCustomerCreatePageController,
    MasterSupplierCreatePageController: MasterSupplierCreatePageController,
    MasterProductCreatePageController: MasterProductCreatePageController,
    MasterRackCreatePageController: MasterRackCreatePageController,
    ProcurementCreatePageController: ProcurementCreatePageController,
    ProcurementDetailPageController: ProcurementDetailPageController,
    InventoryGrCreatePageController: InventoryGrCreatePageController,
    DeliveryCreatePageController: DeliveryCreatePageController,
    DeliveryBastPageController: DeliveryBastPageController,
    DeliveryPrintPageController: DeliveryPrintPageController,
    BillingCreatePageController: BillingCreatePageController,
    BillingPaymentPageController: BillingPaymentPageController,
    BillingPrintPageController: BillingPrintPageController,
    saveDatabase: saveDatabase,
    resetDatabase: resetDatabase,
    formatRupiah: formatRupiah,
    formatMoneyRBAC: formatMoneyRBAC,
    terbilang: terbilang,
    renderStatusBadge: renderStatusBadge,
    escapeHtml: escapeHtml,
    addAuditLog: addAuditLog,
    showToast: showToast,
    showConfirmAlert: showConfirmAlert,
    ThemeManager: ThemeManager
  };

  document.addEventListener('DOMContentLoaded', function () {
    ThemeManager.init();
    RoleManager.initTopbarSwitcher();
    DashboardController.init();
    OrdersController.init();
    MasterDataController.init();
    InventoryController.init();
    ProcurementController.init();
    DeliveryController.init();
    BillingController.init();
    WarrantyController.init();
    WarrantyPrintPageController.init();
    ArchiveController.init();
    UsersController.init();
    CmsWebController.init();
    UsersCreatePageController.init();
    OrderCreatePageController.init();
    OrderDetailPageController.init();
    MasterCustomerCreatePageController.init();
    MasterSupplierCreatePageController.init();
    MasterProductCreatePageController.init();
    MasterRackCreatePageController.init();
    ProcurementCreatePageController.init();
    ProcurementDetailPageController.init();
    InventoryGrCreatePageController.init();
    DeliveryCreatePageController.init();
    DeliveryBastPageController.init();
    DeliveryPrintPageController.init();
    BillingCreatePageController.init();
    BillingPaymentPageController.init();
    BillingPrintPageController.init();
    syncResponsiveTableLabels(document);
    RoleManager.onChange(function () {
      syncResponsiveTableLabels(document);
    });
    if (typeof MutationObserver !== 'undefined' && document.body) {
      var tblObserver = new MutationObserver(function (mutations) {
        for (var m = 0; m < mutations.length; m++) {
          if (mutations[m].addedNodes && mutations[m].addedNodes.length > 0) {
            syncResponsiveTableLabels(document);
            break;
          }
        }
      });
      tblObserver.observe(document.body, { childList: true, subtree: true });
    }
  });
})();
