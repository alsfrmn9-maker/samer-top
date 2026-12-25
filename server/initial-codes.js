'use strict';

// Pre-hashed activation codes for Samer Top S 1.7.0 (20 x 50pt, 10 x 20pt).
// Plaintext codes are intentionally NOT stored in the repository.
// Each hash is SHA-256 of "samer-top:v1:activation:" + normalized uppercase code.
const INITIAL_SEEDED_CODES = [
  {
    "id": "seed-50-01",
    "hash": "82d7b0716b40df09e3c8492ff4d9565cf9482ff8ea90544e10ee9d51668845e3",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-02",
    "hash": "87b09c111d128d1d18724d5e8a01f8855b30590c4a524bd4ec1a34455f00a3c1",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-03",
    "hash": "8b61cd9e34dd5e9bc81b89590a5585520bcc45da5c913e43ef15d4dee7e406eb",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-04",
    "hash": "f9df8155896dd87076745e1decf919ba6ba49dc2235dad4e89e6eddc411d0339",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-05",
    "hash": "6918cc4584e7ad6fed20d430ee1590c6d161a4414ca4b1d0da96b86665ae47c1",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-06",
    "hash": "e15397c21e59c529372f9ae7bbf0af8ebf83e483415f55d79ac8d3339ebc1488",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-07",
    "hash": "ebfeb514576b55160a5ff65873c22b36228c2f85af6daa9d2a9ab1750e1c71d2",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-08",
    "hash": "6f33ec44b2aaf778d1a7264a66fa636bfacf19ebc00d89c64945b76a3248f1b1",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-09",
    "hash": "a9c281bbaea99a772b03baaa1fe63c6e3b84ff3bb10984810de127924478fc44",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-10",
    "hash": "232742809ca0f67a4bfdccbb36ade42a7c8ee7b0f5f74567e4f43892430f249b",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-11",
    "hash": "1aa833da53eea84e76853adffd226feffee6412bab76960b08e93f06d4be12c3",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-12",
    "hash": "e61ad300270b4eaab4e75e248aab568cbc92eb6e9a8afe4b6b5b0f2ccce5fd4a",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-13",
    "hash": "8eba3ebcd22f61c184f4db0ec27e2e63ba8c1b927e846c3e256b57ece4e4b0f3",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-14",
    "hash": "fc80c8a9d1168ff84943c66bcf6ec0c10365833b561fa31f039aefc152a5a21b",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-15",
    "hash": "3544691c5afe586229f88c1566c99222fa53d6d27c46e755124279001ac2a072",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-16",
    "hash": "fce54c3703b328203beb8fd5d885e3a02d8639aa29b3b84ca5f1a51b9862d20d",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-17",
    "hash": "b39e33fff4995272f190a1fb1b5e8da87944dbf72dea5d779fc94ff77976494e",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-18",
    "hash": "a14476709fd5116dfbacc28479a3249b15b2d44c9b9ffb05920b0324b445f230",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-19",
    "hash": "a8004217546f5c45628876eeef67db63adb8277f86d9647b7538bde362c4bf4b",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-50-20",
    "hash": "fc094db82082e11b64bfb773299daca3ad57a4e1befed40b147b399a36f424dd",
    "masked": "SAMER-50-****-****",
    "points": 50,
    "batch": "initial-50-s170"
  },
  {
    "id": "seed-20-01",
    "hash": "bdc64e91895b0b62dfdbf5efd325c688b601402d06ad5b2d54863058f088c18b",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-02",
    "hash": "96eeb913afcf66799eb9235fde81aaeae66796c89415697035f02be23d50c202",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-03",
    "hash": "5822ff1a4761685b6ae44f0f088e7db2c814e8b46d830721eca6a6a6d182302f",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-04",
    "hash": "1d71d2d83ea0f84372900ba7f17cd3d653783da061f73e1d649d842116ef904d",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-05",
    "hash": "7ff267439985ae520e50bab498068329cba7e7c754eea5bce23ccc8531943c2a",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-06",
    "hash": "9651d97751516acd0b9f75e7523dffc2b8f0cc9412ae23d91e3cacb322eac2e3",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-07",
    "hash": "ed2d4116c3ac925aa24f8c94b2392e8be9d5ccc76f33a78e6f7253c1e750e61f",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-08",
    "hash": "c20d9dd2ff8549b2497e346fe35db7e3f61c642be3a856b2cb4f33b129aca1b1",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-09",
    "hash": "a0b77701947072b4a3ca83f76af65b9d330fdbce1702caf4152b001acb82ee97",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  },
  {
    "id": "seed-20-10",
    "hash": "cf221b7ca9829c89974753e905c49dffece7e4e7bea4e2fbfb43c598cfb514e6",
    "masked": "SAMER-20-****-****",
    "points": 20,
    "batch": "initial-20-s170"
  }
];

module.exports = { INITIAL_SEEDED_CODES };
