// Made by scripts/cars.py from the original pictures: do not edit by hand. Bundled in the app, so a car shows at once, also offline.
// key: what the live charging notification asks Android for (drawable car_<key>).

export interface CarPicture {
  brand: string;
  model: string;
  key: string;
  /** width / height of the picture */
  ratio: number;
  src: number;
}

export const CAR_PICTURES: CarPicture[] = [
  { brand: "Audi", model: "Q8 e-tron", key: "audi_q8_e_tron", ratio: 2.719, src: require("../../assets/cars/audi-q8-e-tron.webp") },
  { brand: "Audi", model: "e-tron GT", key: "audi_e_tron_gt", ratio: 3.285, src: require("../../assets/cars/audi-e-tron-gt.webp") },
  { brand: "BMW", model: "i4", key: "bmw_i4", ratio: 3.061, src: require("../../assets/cars/bmw-i4.webp") },
  { brand: "BMW", model: "i5", key: "bmw_i5", ratio: 3.082, src: require("../../assets/cars/bmw-i5.webp") },
  { brand: "BMW", model: "i7", key: "bmw_i7", ratio: 3.180, src: require("../../assets/cars/bmw-i7.webp") },
  { brand: "BMW", model: "iX", key: "bmw_ix", ratio: 2.500, src: require("../../assets/cars/bmw-ix.webp") },
  { brand: "BMW", model: "iX1", key: "bmw_ix1", ratio: 2.564, src: require("../../assets/cars/bmw-ix1.webp") },
  { brand: "BYD", model: "Atto 3", key: "byd_atto_3", ratio: 2.535, src: require("../../assets/cars/byd-atto-3.webp") },
  { brand: "BYD", model: "Seal", key: "byd_seal", ratio: 3.030, src: require("../../assets/cars/byd-seal.webp") },
  { brand: "BYD", model: "Sealion 7", key: "byd_sealion_7", ratio: 2.601, src: require("../../assets/cars/byd-sealion-7.webp") },
  { brand: "BYD", model: "eMAX 7", key: "byd_emax_7", ratio: 2.601, src: require("../../assets/cars/byd-emax-7.webp") },
  { brand: "Citroen", model: "eC3", key: "citroen_ec3", ratio: 2.387, src: require("../../assets/cars/citroen-ec3.webp") },
  { brand: "Hyundai", model: "Creta Electric", key: "hyundai_creta_electric", ratio: 2.486, src: require("../../assets/cars/hyundai-creta-electric.webp") },
  { brand: "Hyundai", model: "Ioniq 5", key: "hyundai_ioniq_5", ratio: 2.632, src: require("../../assets/cars/hyundai-ioniq-5.webp") },
  { brand: "Hyundai", model: "Kona Electric", key: "hyundai_kona_electric", ratio: 2.579, src: require("../../assets/cars/hyundai-kona-electric.webp") },
  { brand: "Jaguar", model: "I-Pace", key: "jaguar_i_pace", ratio: 2.744, src: require("../../assets/cars/jaguar-i-pace.webp") },
  { brand: "Kia", model: "Carens Clavis EV", key: "kia_carens_clavis_ev", ratio: 2.507, src: require("../../assets/cars/kia-carens-clavis-ev.webp") },
  { brand: "Kia", model: "EV6", key: "kia_ev6", ratio: 2.804, src: require("../../assets/cars/kia-ev6.webp") },
  { brand: "Kia", model: "EV9", key: "kia_ev9", ratio: 2.594, src: require("../../assets/cars/kia-ev9.webp") },
  { brand: "Kia", model: "Syros EV", key: "kia_syros_ev", ratio: 2.356, src: require("../../assets/cars/kia-syros-ev.webp") },
  { brand: "MG", model: "Comet EV", key: "mg_comet_ev", ratio: 1.782, src: require("../../assets/cars/mg-comet-ev.webp") },
  { brand: "MG", model: "Cyberster", key: "mg_cyberster", ratio: 3.158, src: require("../../assets/cars/mg-cyberster.webp") },
  { brand: "MG", model: "M9", key: "mg_m9", ratio: 2.727, src: require("../../assets/cars/mg-m9.webp") },
  { brand: "MG", model: "Windsor EV", key: "mg_windsor_ev", ratio: 2.439, src: require("../../assets/cars/mg-windsor-ev.webp") },
  { brand: "MG", model: "ZS EV", key: "mg_zs_ev", ratio: 2.446, src: require("../../assets/cars/mg-zs-ev.webp") },
  { brand: "MINI", model: "Cooper SE", key: "mini_cooper_se", ratio: 2.432, src: require("../../assets/cars/mini-cooper-se.webp") },
  { brand: "MINI", model: "Countryman Electric", key: "mini_countryman_electric", ratio: 2.473, src: require("../../assets/cars/mini-countryman-electric.webp") },
  { brand: "Mahindra", model: "BE 6", key: "mahindra_be_6", ratio: 2.514, src: require("../../assets/cars/mahindra-be-6.webp") },
  { brand: "Mahindra", model: "XEV 9S", key: "mahindra_xev_9s", ratio: 2.479, src: require("../../assets/cars/mahindra-xev-9s.webp") },
  { brand: "Mahindra", model: "XEV 9e", key: "mahindra_xev_9e", ratio: 2.655, src: require("../../assets/cars/mahindra-xev-9e.webp") },
  { brand: "Mahindra", model: "XUV 3XO EV", key: "mahindra_xuv_3xo_ev", ratio: 2.174, src: require("../../assets/cars/mahindra-xuv-3xo-ev.webp") },
  { brand: "Mahindra", model: "XUV400", key: "mahindra_xuv400", ratio: 2.284, src: require("../../assets/cars/mahindra-xuv400.webp") },
  { brand: "Maruti", model: "e Vitara", key: "maruti_e_vitara", ratio: 2.528, src: require("../../assets/cars/maruti-e-vitara.webp") },
  { brand: "Mercedes", model: "EQA", key: "mercedes_eqa", ratio: 2.528, src: require("../../assets/cars/mercedes-eqa.webp") },
  { brand: "Mercedes", model: "EQB", key: "mercedes_eqb", ratio: 2.564, src: require("../../assets/cars/mercedes-eqb.webp") },
  { brand: "Mercedes", model: "EQE SUV", key: "mercedes_eqe_suv", ratio: 2.500, src: require("../../assets/cars/mercedes-eqe-suv.webp") },
  { brand: "Mercedes", model: "EQS SUV", key: "mercedes_eqs_suv", ratio: 2.812, src: require("../../assets/cars/mercedes-eqs-suv.webp") },
  { brand: "Mercedes", model: "EQS", key: "mercedes_eqs", ratio: 3.125, src: require("../../assets/cars/mercedes-eqs.webp") },
  { brand: "Mercedes", model: "G 580", key: "mercedes_g_580", ratio: 2.326, src: require("../../assets/cars/mercedes-g-580.webp") },
  { brand: "Porsche", model: "Macan Electric", key: "porsche_macan_electric", ratio: 2.687, src: require("../../assets/cars/porsche-macan-electric.webp") },
  { brand: "Porsche", model: "Taycan", key: "porsche_taycan", ratio: 3.321, src: require("../../assets/cars/porsche-taycan.webp") },
  { brand: "Tata", model: "Curvv EV", key: "tata_curvv_ev", ratio: 2.500, src: require("../../assets/cars/tata-curvv-ev.webp") },
  { brand: "Tata", model: "Harrier EV", key: "tata_harrier_ev", ratio: 2.479, src: require("../../assets/cars/tata-harrier-ev.webp") },
  { brand: "Tata", model: "Nexon EV", key: "tata_nexon_ev", ratio: 2.493, src: require("../../assets/cars/tata-nexon-ev.webp") },
  { brand: "Tata", model: "Punch EV", key: "tata_punch_ev", ratio: 2.267, src: require("../../assets/cars/tata-punch-ev.webp") },
  { brand: "Tata", model: "Sierra EV", key: "tata_sierra_ev", ratio: 2.375, src: require("../../assets/cars/tata-sierra-ev.webp") },
  { brand: "Tata", model: "Tiago EV", key: "tata_tiago_ev", ratio: 2.290, src: require("../../assets/cars/tata-tiago-ev.webp") },
  { brand: "Tata", model: "Tigor EV", key: "tata_tigor_ev", ratio: 2.473, src: require("../../assets/cars/tata-tigor-ev.webp") },
  { brand: "Tesla", model: "Model Y", key: "tesla_model_y", ratio: 2.679, src: require("../../assets/cars/tesla-model-y.webp") },
  { brand: "Toyota", model: "Urban Cruiser Ebella", key: "toyota_urban_cruiser_ebella", ratio: 2.521, src: require("../../assets/cars/toyota-urban-cruiser-ebella.webp") },
  { brand: "VinFast", model: "VF 6", key: "vinfast_vf_6", ratio: 2.500, src: require("../../assets/cars/vinfast-vf-6.webp") },
  { brand: "VinFast", model: "VF 7", key: "vinfast_vf_7", ratio: 2.521, src: require("../../assets/cars/vinfast-vf-7.webp") },
  { brand: "VinFast", model: "VF MPV 7", key: "vinfast_vf_mpv_7", ratio: 2.586, src: require("../../assets/cars/vinfast-vf-mpv-7.webp") },
  { brand: "Volvo", model: "EC40", key: "volvo_ec40", ratio: 2.609, src: require("../../assets/cars/volvo-ec40.webp") },
  { brand: "Volvo", model: "EX30", key: "volvo_ex30", ratio: 2.479, src: require("../../assets/cars/volvo-ex30.webp") },
  { brand: "Volvo", model: "EX40", key: "volvo_ex40", ratio: 2.514, src: require("../../assets/cars/volvo-ex40.webp") },
];
