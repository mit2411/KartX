export interface StoreBranch {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  pincode: string;
  address: string;
  phone: string;
  email: string;
  hours: string;
  lat: number;
  lng: number;
  type: 'HQ & Hub' | 'Fulfillment Hub' | 'Experience Store' | 'Pickup Point';
  services: string[];
  sameDayCutoff: string;
}

export const STORE_BRANCHES: StoreBranch[] = [
  {
    id: 'amd-hq',
    code: 'KRT-AMD-01',
    name: 'Kartx HQ & Central Fulfillment Hub',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '380009',
    address: '4th Floor, Navrangpura Tech Plaza, CG Road, Ahmedabad, Gujarat 380009',
    phone: '+91 79 4000 1001',
    email: 'ahmedabad@kartx.in',
    hours: 'Mon–Sun · 9:00 AM – 9:30 PM',
    lat: 23.0225,
    lng: 72.5714,
    type: 'HQ & Hub',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub', 'Express Dispatch'],
    sameDayCutoff: '5:00 PM',
  },
  {
    id: 'srt-01',
    code: 'KRT-SRT-02',
    name: 'Kartx Surat Ring Road Hub',
    city: 'Surat',
    state: 'Gujarat',
    pincode: '395002',
    address: 'Unit 12, Textile & Tech Arcade, Ring Road, Surat, Gujarat 395002',
    phone: '+91 261 400 2201',
    email: 'surat@kartx.in',
    hours: 'Mon–Sun · 9:30 AM – 9:00 PM',
    lat: 21.1702,
    lng: 72.8311,
    type: 'Fulfillment Hub',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Reseller Hub', 'Express Dispatch'],
    sameDayCutoff: '4:30 PM',
  },
  {
    id: 'bom-01',
    code: 'KRT-BOM-03',
    name: 'Kartx Mumbai Experience Store & Hub',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400053',
    address: 'Plot 28, Link Road, Andheri West, Mumbai, Maharashtra 400053',
    phone: '+91 22 4000 3301',
    email: 'mumbai@kartx.in',
    hours: 'Mon–Sun · 10:00 AM – 10:00 PM',
    lat: 19.1364,
    lng: 72.8296,
    type: 'Experience Store',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub', 'Live Demo Desk'],
    sameDayCutoff: '6:00 PM',
  },
  {
    id: 'pnq-01',
    code: 'KRT-PNQ-04',
    name: 'Kartx Pune Hinjewadi Pickup Hub',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411057',
    address: 'Tower B, Ground Level, Phase 1 IT Park, Hinjewadi, Pune, Maharashtra 411057',
    phone: '+91 20 4000 4401',
    email: 'pune@kartx.in',
    hours: 'Mon–Sun · 9:30 AM – 9:00 PM',
    lat: 18.5913,
    lng: 73.7389,
    type: 'Pickup Point',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Express Dispatch'],
    sameDayCutoff: '4:00 PM',
  },
  {
    id: 'del-01',
    code: 'KRT-DEL-05',
    name: 'Kartx Delhi NCR Mega Hub',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110019',
    address: 'Block C-14, Nehru Place Commercial Complex, New Delhi 110019',
    phone: '+91 11 4000 5501',
    email: 'delhi@kartx.in',
    hours: 'Mon–Sun · 9:30 AM – 9:30 PM',
    lat: 28.5494,
    lng: 77.2519,
    type: 'Experience Store',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub', 'Live Demo Desk'],
    sameDayCutoff: '6:00 PM',
  },
  {
    id: 'ggn-01',
    code: 'KRT-GGN-06',
    name: 'Kartx Gurugram CyberHub Express',
    city: 'Gurugram',
    state: 'Haryana',
    pincode: '122002',
    address: 'Shop 7, DLF Phase 2 Boulevard, MG Road, Gurugram, Haryana 122002',
    phone: '+91 124 400 6601',
    email: 'gurugram@kartx.in',
    hours: 'Mon–Sun · 10:00 AM – 9:30 PM',
    lat: 28.4817,
    lng: 77.0815,
    type: 'Pickup Point',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Express Dispatch'],
    sameDayCutoff: '5:00 PM',
  },
  {
    id: 'blr-01',
    code: 'KRT-BLR-07',
    name: 'Kartx Bengaluru Indiranagar Store',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    address: '742, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
    phone: '+91 80 4000 7701',
    email: 'bengaluru@kartx.in',
    hours: 'Mon–Sun · 10:00 AM – 10:00 PM',
    lat: 12.9716,
    lng: 77.6412,
    type: 'Experience Store',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub', 'Live Demo Desk'],
    sameDayCutoff: '6:00 PM',
  },
  {
    id: 'hyd-01',
    code: 'KRT-HYD-08',
    name: 'Kartx Hyderabad HITEC City Hub',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500081',
    address: 'Plot 19, Madhapur Main Road, HITEC City, Hyderabad, Telangana 500081',
    phone: '+91 40 4000 8801',
    email: 'hyderabad@kartx.in',
    hours: 'Mon–Sun · 9:30 AM – 9:30 PM',
    lat: 17.4435,
    lng: 78.3772,
    type: 'Fulfillment Hub',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Express Dispatch'],
    sameDayCutoff: '5:00 PM',
  },
  {
    id: 'maa-01',
    code: 'KRT-MAA-09',
    name: 'Kartx Chennai T. Nagar Hub',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pincode: '600017',
    address: '88, North Usman Road, T. Nagar, Chennai, Tamil Nadu 600017',
    phone: '+91 44 4000 9901',
    email: 'chennai@kartx.in',
    hours: 'Mon–Sun · 9:30 AM – 9:00 PM',
    lat: 13.0418,
    lng: 80.2341,
    type: 'Fulfillment Hub',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub'],
    sameDayCutoff: '4:30 PM',
  },
  {
    id: 'ccu-01',
    code: 'KRT-CCU-10',
    name: 'Kartx Kolkata Park Street Hub',
    city: 'Kolkata',
    state: 'West Bengal',
    pincode: '700016',
    address: '21, Park Street Mansion, Kolkata, West Bengal 700016',
    phone: '+91 33 4000 1010',
    email: 'kolkata@kartx.in',
    hours: 'Mon–Sun · 10:00 AM – 9:00 PM',
    lat: 22.5535,
    lng: 88.3521,
    type: 'Fulfillment Hub',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Reseller Hub', 'Express Dispatch'],
    sameDayCutoff: '4:00 PM',
  },
  {
    id: 'jai-01',
    code: 'KRT-JAI-11',
    name: 'Kartx Jaipur Malviya Nagar Center',
    city: 'Jaipur',
    state: 'Rajasthan',
    pincode: '302017',
    address: 'G-5, Gaurav Tower Marg, Malviya Nagar, Jaipur, Rajasthan 302017',
    phone: '+91 141 400 1111',
    email: 'jaipur@kartx.in',
    hours: 'Mon–Sat · 9:30 AM – 8:30 PM',
    lat: 26.8549,
    lng: 75.8056,
    type: 'Pickup Point',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Reseller Hub'],
    sameDayCutoff: '4:00 PM',
  },
  {
    id: 'lko-01',
    code: 'KRT-LKO-12',
    name: 'Kartx Lucknow Gomti Nagar Hub',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    pincode: '226010',
    address: 'Plot 9, Vibhuti Khand, Gomti Nagar, Lucknow, Uttar Pradesh 226010',
    phone: '+91 522 400 1212',
    email: 'lucknow@kartx.in',
    hours: 'Mon–Sat · 10:00 AM – 8:30 PM',
    lat: 26.8682,
    lng: 81.0056,
    type: 'Fulfillment Hub',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Express Dispatch'],
    sameDayCutoff: '3:30 PM',
  },
  {
    id: 'idr-01',
    code: 'KRT-IDR-13',
    name: 'Kartx Indore Vijay Nagar Hub',
    city: 'Indore',
    state: 'Madhya Pradesh',
    pincode: '452010',
    address: 'PU-4, Scheme 54, AB Road, Vijay Nagar, Indore, Madhya Pradesh 452010',
    phone: '+91 731 400 1313',
    email: 'indore@kartx.in',
    hours: 'Mon–Sat · 10:00 AM – 8:30 PM',
    lat: 22.7533,
    lng: 75.8937,
    type: 'Pickup Point',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Reseller Hub'],
    sameDayCutoff: '3:30 PM',
  },
  {
    id: 'cok-01',
    code: 'KRT-COK-14',
    name: 'Kartx Kochi Edappally Hub',
    city: 'Kochi',
    state: 'Kerala',
    pincode: '682024',
    address: 'NH 66 Bypass Junction, Edappally, Kochi, Kerala 682024',
    phone: '+91 484 400 1414',
    email: 'kochi@kartx.in',
    hours: 'Mon–Sun · 10:00 AM – 9:00 PM',
    lat: 10.0261,
    lng: 76.3125,
    type: 'Fulfillment Hub',
    services: ['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center'],
    sameDayCutoff: '4:00 PM',
  },
];

export function findNearestBranch(pincodeOrCity: string): StoreBranch {
  const q = pincodeOrCity.trim().toLowerCase();
  if (!q) return STORE_BRANCHES[0];

  const exactCity = STORE_BRANCHES.find((b) => b.city.toLowerCase() === q || b.state.toLowerCase() === q);
  if (exactCity) return exactCity;

  const prefix = q.slice(0, 2);
  if (prefix === '38' || prefix === '36' || prefix === '37') return STORE_BRANCHES[0]; // Ahmedabad
  if (prefix === '39') return STORE_BRANCHES[1]; // Surat
  if (prefix === '40' || prefix === '42') return STORE_BRANCHES[2]; // Mumbai
  if (prefix === '41' || prefix === '43' || prefix === '44') return STORE_BRANCHES[3]; // Pune
  if (prefix === '11' || prefix === '20') return STORE_BRANCHES[4]; // Delhi
  if (prefix === '12' || prefix === '13' || prefix === '14' || prefix === '16') return STORE_BRANCHES[5]; // Gurugram
  if (prefix === '56' || prefix === '57' || prefix === '58' || prefix === '59') return STORE_BRANCHES[6]; // Bengaluru
  if (prefix === '50' || prefix === '51' || prefix === '52' || prefix === '53') return STORE_BRANCHES[7]; // Hyderabad
  if (prefix === '60' || prefix === '61' || prefix === '62' || prefix === '63' || prefix === '64') return STORE_BRANCHES[8]; // Chennai
  if (prefix === '70' || prefix === '71' || prefix === '72' || prefix === '73' || prefix === '74') return STORE_BRANCHES[9]; // Kolkata
  if (prefix === '30' || prefix === '31' || prefix === '32' || prefix === '33' || prefix === '34') return STORE_BRANCHES[10]; // Jaipur
  if (prefix === '22' || prefix === '21' || prefix === '23' || prefix === '24' || prefix === '26' || prefix === '27') return STORE_BRANCHES[11]; // Lucknow
  if (prefix === '45' || prefix === '46' || prefix === '47' || prefix === '48') return STORE_BRANCHES[12]; // Indore
  if (prefix === '67' || prefix === '68' || prefix === '69') return STORE_BRANCHES[13]; // Kochi

  const byText = STORE_BRANCHES.find(
    (b) =>
      b.city.toLowerCase().includes(q) ||
      b.state.toLowerCase().includes(q) ||
      b.pincode.startsWith(q.slice(0, 3)),
  );
  return byText ?? STORE_BRANCHES[0];
}
