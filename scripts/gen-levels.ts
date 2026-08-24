/**
 * CLI sinh level đã verify.
 *
 *   npm run gen -- --count 30 --size 6x7            # in JSON ra stdout
 *   npm run gen -- --count 10 --size 6x6 --holes 5 --free-end
 *   npm run gen -- --campaign                       # chỉ sinh màn còn thiếu, giữ nguyên màn đã có
 *   npm run gen -- --campaign --regen builtin-007   # ép sinh lại một vài màn
 *   npm run gen -- --campaign --all                 # dựng lại toàn bộ (đổi nội dung màn cũ!)
 */
import { writeFileSync } from 'node:fs';
import { BUILTIN_LEVELS } from '../src/levels/builtin.ts';
import { generateLevel } from '../src/core/generator.ts';
import { toAscii } from '../src/core/grid.ts';
import { canonicalKey, findDuplicates } from '../src/core/identity.ts';
import { solve } from '../src/core/solver.ts';
import { withoutSolution } from '../src/core/types.ts';
import type { Level } from '../src/core/types.ts';
import { isSolution, validateLevel } from '../src/core/validator.ts';

interface Args {
  count: number;
  cols: number;
  rows: number;
  holes: number;
  seed: number;
  fixedEnd: boolean;
  trimEnds: number;
  campaign: boolean;
  regen: string[];
  regenAll: boolean;
  out: string | null;
  pretty: boolean;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    count: 1,
    cols: 6,
    rows: 6,
    holes: 0,
    seed: 1,
    fixedEnd: true,
    trimEnds: 0,
    campaign: false,
    regen: [],
    regenAll: false,
    out: null,
    pretty: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = (): string => {
      const v = argv[i + 1];
      if (v === undefined) throw new Error(`Thiếu giá trị cho ${a}`);
      i += 1;
      return v;
    };
    switch (a) {
      case '--count':
        args.count = Number(next());
        break;
      case '--size': {
        const [c, r] = next().toLowerCase().split('x');
        args.cols = Number(c);
        args.rows = Number(r);
        break;
      }
      case '--holes':
        args.holes = Number(next());
        break;
      case '--seed':
        args.seed = Number(next());
        break;
      case '--free-end':
        args.fixedEnd = false;
        break;
      case '--trim':
        args.trimEnds = Number(next());
        break;
      case '--campaign':
        args.campaign = true;
        break;
      case '--regen':
        args.campaign = true;
        args.regen.push(...next().split(',').map((v) => v.trim()).filter(Boolean));
        break;
      case '--all':
        args.campaign = true;
        args.regenAll = true;
        break;
      case '--out':
        args.out = next();
        break;
      case '--pretty':
        args.pretty = true;
        break;
      case '--help':
      case '-h':
        console.log(HELP);
        process.exit(0);
        break;
      default:
        throw new Error(`Tham số không hiểu: ${a}`);
    }
  }
  return args;
}

const HELP = `
Sinh level One Line (đã verify bằng solver).

  --count <n>       số level cần sinh (mặc định 1)
  --size <CxR>      kích thước board, ví dụ 6x7 (mặc định 6x6)
  --holes <n>       số ô khoét thành void (mặc định 0)
  --seed <n>        seed PRNG (mặc định 1)
  --free-end        end = null (mặc định end cố định)
  --trim <n>        cắt tối đa n ô ở hai đầu nghiệm
  --campaign        sinh lại toàn bộ src/levels/builtin.ts
  --regen <ids>     ép sinh lại các id cho trước, ví dụ builtin-007,builtin-012
  --all             dựng lại toàn bộ campaign (đổi nội dung màn cũ)
  --out <path>      ghi ra file thay vì stdout
  --pretty          in kèm sơ đồ ASCII
`.trim();

/** Kiểm tra lại lần cuối trước khi phát hành: không tin generator một mình. */
function verify(level: Level): void {
  const report = validateLevel(level);
  if (!report.ok) throw new Error(`${level.id} không hợp lệ: ${report.errors.join('; ')}`);
  if (!level.solution || !isSolution(level, level.solution)) {
    throw new Error(`${level.id}: solution không phải nghiệm hợp lệ`);
  }
  if (solve(withoutSolution(level)) === null) {
    throw new Error(`${level.id}: solver không tìm được nghiệm`);
  }
}

// ---------------------------------------------------------------- campaign

interface CampaignSpec {
  /**
   * Id cố định, KHÔNG suy ra từ vị trí trong mảng: progress lưu theo id nên
   * chèn màn mới vào giữa campaign không được phép làm lệch id của màn cũ.
   * Id mới cấp theo số tiếp theo còn trống, không cần liền với vị trí.
   */
  id: string;
  name: string;
  cols: number;
  rows: number;
  holes: number;
  fixedEnd: boolean;
  seed: number;
}

/**
 * Thứ tự trong mảng = thứ tự chơi và thứ tự mở khoá.
 * Cấp độ (xem src/levels/tiers.ts) chia theo diện tích lưới, và phải là các
 * đoạn liền mạch trong mảng này — thêm màn ở cấp nào thì chèn vào đúng đoạn đó.
 *
 *   Beginner  3×3 – 4×5     Hard    8×9 – 11×11
 *   Easy      5×5 – 6×6     Expert  11×12 – 12×14
 *   Medium    6×7 – 8×8
 */
const CAMPAIGN: readonly CampaignSpec[] = [
  { id: 'builtin-001', name: 'Nét đầu tiên', cols: 3, rows: 3, holes: 0, fixedEnd: false, seed: 101 },
  { id: 'builtin-002', name: 'Đường vòng', cols: 4, rows: 3, holes: 0, fixedEnd: false, seed: 102 },
  { id: 'builtin-003', name: 'Ô vuông nhỏ', cols: 4, rows: 4, holes: 0, fixedEnd: false, seed: 103 },
  { id: 'builtin-004', name: 'Bốn góc', cols: 5, rows: 4, holes: 0, fixedEnd: false, seed: 104 },
  { id: 'builtin-005', name: 'Con thoi', cols: 4, rows: 5, holes: 0, fixedEnd: false, seed: 105 },

  // Beginner (tiếp): board vẫn nhỏ, bắt đầu có ô trống. Nửa sau giới thiệu đích
  // cố định — trước đây mãi tới màn 6×6 người chơi mới gặp cơ chế này.
  // Trần của cấp này là diện tích 20, tức chỉ còn 4×5 và 3×6 là board lớn nhất.
  { id: 'builtin-051', name: 'Ba cột', cols: 3, rows: 5, holes: 0, fixedEnd: false, seed: 151 },
  { id: 'builtin-052', name: 'Ô trống', cols: 4, rows: 4, holes: 2, fixedEnd: false, seed: 152 },
  { id: 'builtin-061', name: 'Ngã rẽ', cols: 3, rows: 5, holes: 2, fixedEnd: false, seed: 161 },
  { id: 'builtin-053', name: 'Cột dài', cols: 3, rows: 6, holes: 0, fixedEnd: false, seed: 153 },
  { id: 'builtin-054', name: 'Bậc nhỏ', cols: 4, rows: 5, holes: 4, fixedEnd: false, seed: 154 },
  { id: 'builtin-062', name: 'Lối vòng', cols: 3, rows: 6, holes: 4, fixedEnd: false, seed: 162 },
  { id: 'builtin-055', name: 'Khe hẹp', cols: 4, rows: 5, holes: 2, fixedEnd: false, seed: 155 },
  { id: 'builtin-056', name: 'Móc câu', cols: 5, rows: 4, holes: 3, fixedEnd: false, seed: 156 },
  { id: 'builtin-057', name: 'Chữ Z', cols: 3, rows: 6, holes: 2, fixedEnd: false, seed: 157 },
  { id: 'builtin-063', name: 'Then chốt', cols: 3, rows: 5, holes: 0, fixedEnd: true, seed: 163 },
  { id: 'builtin-058', name: 'Chạm đích', cols: 4, rows: 4, holes: 0, fixedEnd: true, seed: 158 },
  { id: 'builtin-064', name: 'Ô lệch', cols: 4, rows: 4, holes: 2, fixedEnd: true, seed: 164 },
  { id: 'builtin-059', name: 'Hai đầu', cols: 4, rows: 5, holes: 2, fixedEnd: true, seed: 159 },
  { id: 'builtin-065', name: 'Cuối nét', cols: 4, rows: 5, holes: 4, fixedEnd: true, seed: 165 },
  { id: 'builtin-060', name: 'Nét gọn', cols: 4, rows: 5, holes: 0, fixedEnd: true, seed: 160 },

  // Easy: trần diện tích 36 cho phép 6 cỡ board — 4×6, 4×7, 5×5, 5×6, 5×7, 6×6.
  // Board hẹp-dài (4×6, 4×7, 5×7) chơi như hành lang, khác hẳn board vuông,
  // nên dùng cả sáu cỡ thay vì chỉ 5×5/5×6/6×6. Nửa đầu đích tự do, nửa sau
  // đích cố định, trong mỗi nửa thì board to dần.
  { id: 'builtin-087', name: 'Lối mòn', cols: 3, rows: 7, holes: 0, fixedEnd: false, seed: 287 },
  { id: 'builtin-088', name: 'Đường ray', cols: 3, rows: 8, holes: 2, fixedEnd: false, seed: 288 },
  { id: 'builtin-066', name: 'Khung hẹp', cols: 4, rows: 6, holes: 4, fixedEnd: false, seed: 266 },
  { id: 'builtin-067', name: 'Hai lối', cols: 4, rows: 6, holes: 2, fixedEnd: false, seed: 267 },
  { id: 'builtin-068', name: 'Dải dọc', cols: 4, rows: 6, holes: 0, fixedEnd: false, seed: 268 },
  { id: 'builtin-006', name: 'Lỗ thủng', cols: 5, rows: 5, holes: 2, fixedEnd: false, seed: 206 },
  { id: 'builtin-007', name: 'Khuyết một góc', cols: 5, rows: 5, holes: 3, fixedEnd: false, seed: 207 },
  { id: 'builtin-069', name: 'Vụn vỡ', cols: 5, rows: 5, holes: 4, fixedEnd: false, seed: 269 },
  { id: 'builtin-070', name: 'Ô năm', cols: 5, rows: 5, holes: 0, fixedEnd: false, seed: 270 },
  { id: 'builtin-071', name: 'Rãnh sâu', cols: 4, rows: 7, holes: 3, fixedEnd: false, seed: 271 },
  { id: 'builtin-072', name: 'Thang dài', cols: 4, rows: 7, holes: 0, fixedEnd: false, seed: 272 },
  { id: 'builtin-089', name: 'Bậc cao', cols: 4, rows: 8, holes: 4, fixedEnd: false, seed: 289 },
  { id: 'builtin-090', name: 'Tháp đứng', cols: 4, rows: 8, holes: 0, fixedEnd: false, seed: 290 },
  { id: 'builtin-091', name: 'Cầu thang', cols: 4, rows: 9, holes: 6, fixedEnd: false, seed: 291 },
  { id: 'builtin-008', name: 'Chữ L', cols: 6, rows: 5, holes: 4, fixedEnd: false, seed: 208 },
  { id: 'builtin-009', name: 'Chữ T', cols: 5, rows: 6, holes: 4, fixedEnd: false, seed: 209 },
  { id: 'builtin-073', name: 'Xương cá', cols: 5, rows: 6, holes: 6, fixedEnd: false, seed: 273 },
  { id: 'builtin-074', name: 'Ngách nhỏ', cols: 5, rows: 6, holes: 2, fixedEnd: false, seed: 274 },
  { id: 'builtin-075', name: 'Sàn phẳng', cols: 5, rows: 6, holes: 0, fixedEnd: false, seed: 275 },
  { id: 'builtin-092', name: 'Vạt chéo', cols: 5, rows: 7, holes: 2, fixedEnd: false, seed: 292 },
  { id: 'builtin-076', name: 'Gấp nếp', cols: 5, rows: 7, holes: 4, fixedEnd: false, seed: 276 },
  { id: 'builtin-077', name: 'Trải rộng', cols: 5, rows: 7, holes: 0, fixedEnd: false, seed: 277 },
  { id: 'builtin-010', name: 'Bậc thang', cols: 6, rows: 6, holes: 4, fixedEnd: false, seed: 210 },
  { id: 'builtin-011', name: 'Mê lộ nhỏ', cols: 6, rows: 6, holes: 5, fixedEnd: false, seed: 211 },
  { id: 'builtin-012', name: 'Chữ thập', cols: 6, rows: 6, holes: 6, fixedEnd: false, seed: 212 },
  { id: 'builtin-078', name: 'Gần đầy', cols: 6, rows: 6, holes: 2, fixedEnd: false, seed: 278 },
  { id: 'builtin-079', name: 'Vuông lớn', cols: 6, rows: 6, holes: 0, fixedEnd: false, seed: 279 },

  { id: 'builtin-093', name: 'Chốt chặn', cols: 3, rows: 9, holes: 2, fixedEnd: true, seed: 293 },
  { id: 'builtin-080', name: 'Cửa hẹp', cols: 4, rows: 6, holes: 2, fixedEnd: true, seed: 280 },
  { id: 'builtin-081', name: 'Điểm hẹn', cols: 5, rows: 5, holes: 2, fixedEnd: true, seed: 281 },
  { id: 'builtin-082', name: 'Đường ống', cols: 4, rows: 7, holes: 4, fixedEnd: true, seed: 282 },
  { id: 'builtin-094', name: 'Ống khói', cols: 4, rows: 8, holes: 6, fixedEnd: true, seed: 294 },
  { id: 'builtin-095', name: 'Giếng sâu', cols: 4, rows: 9, holes: 4, fixedEnd: true, seed: 295 },
  { id: 'builtin-083', name: 'Ngã tư', cols: 5, rows: 6, holes: 4, fixedEnd: true, seed: 283 },
  { id: 'builtin-013', name: 'Ngã ba', cols: 6, rows: 6, holes: 6, fixedEnd: true, seed: 213 },
  { id: 'builtin-014', name: 'Vòng xoắn', cols: 6, rows: 6, holes: 7, fixedEnd: true, seed: 214 },
  { id: 'builtin-084', name: 'Nút cổ chai', cols: 5, rows: 7, holes: 6, fixedEnd: true, seed: 284 },
  { id: 'builtin-096', name: 'Xà ngang', cols: 6, rows: 6, holes: 5, fixedEnd: true, seed: 296 },
  { id: 'builtin-085', name: 'Vòng khép', cols: 6, rows: 6, holes: 3, fixedEnd: true, seed: 285 },
  { id: 'builtin-086', name: 'Trọn nét', cols: 6, rows: 6, holes: 0, fixedEnd: true, seed: 286 },
  { id: 'builtin-015', name: 'Hai nhánh', cols: 6, rows: 7, holes: 6, fixedEnd: true, seed: 215 },

  { id: 'builtin-016', name: 'Đích cố định', cols: 6, rows: 7, holes: 7, fixedEnd: true, seed: 316 },
  { id: 'builtin-017', name: 'Bẫy ngõ cụt', cols: 7, rows: 7, holes: 8, fixedEnd: true, seed: 317 },
  { id: 'builtin-018', name: 'Rẽ nhánh giả', cols: 7, rows: 7, holes: 7, fixedEnd: true, seed: 318 },
  { id: 'builtin-019', name: 'Hành lang dài', cols: 6, rows: 8, holes: 8, fixedEnd: true, seed: 319 },
  { id: 'builtin-020', name: 'Mê cung', cols: 7, rows: 8, holes: 9, fixedEnd: true, seed: 320 },
  { id: 'builtin-021', name: 'Cầu hẹp', cols: 7, rows: 8, holes: 8, fixedEnd: true, seed: 321 },
  { id: 'builtin-022', name: 'Ba ngã rẽ', cols: 7, rows: 8, holes: 10, fixedEnd: true, seed: 322 },
  { id: 'builtin-023', name: 'Lối thoát', cols: 8, rows: 8, holes: 10, fixedEnd: true, seed: 323 },
  { id: 'builtin-024', name: 'Vòng vây', cols: 8, rows: 8, holes: 12, fixedEnd: true, seed: 324 },
  { id: 'builtin-025', name: 'Nét cuối', cols: 8, rows: 8, holes: 11, fixedEnd: true, seed: 325 },
  { id: 'builtin-097', name: 'Hành lang hẹp', cols: 3, rows: 13, holes: 4, fixedEnd: true, seed: 700 },
  { id: 'builtin-098', name: 'Đường thẳng dài', cols: 3, rows: 14, holes: 6, fixedEnd: true, seed: 701 },
  { id: 'builtin-099', name: 'Cầu vượt', cols: 4, rows: 10, holes: 6, fixedEnd: true, seed: 702 },
  { id: 'builtin-100', name: 'Tháp canh', cols: 4, rows: 11, holes: 8, fixedEnd: true, seed: 703 },
  { id: 'builtin-101', name: 'Sợi chỉ', cols: 4, rows: 12, holes: 6, fixedEnd: true, seed: 704 },
  { id: 'builtin-102', name: 'Dây leo', cols: 4, rows: 13, holes: 10, fixedEnd: true, seed: 705 },
  { id: 'builtin-103', name: 'Cột chống trời', cols: 4, rows: 14, holes: 8, fixedEnd: true, seed: 706 },
  { id: 'builtin-104', name: 'Chân trời dài', cols: 4, rows: 14, holes: 14, fixedEnd: true, seed: 707 },
  { id: 'builtin-105', name: 'Ô bàn cờ', cols: 5, rows: 8, holes: 6, fixedEnd: true, seed: 708 },
  { id: 'builtin-106', name: 'Bậc thềm', cols: 5, rows: 9, holes: 8, fixedEnd: true, seed: 709 },
  { id: 'builtin-107', name: 'Đường mòn', cols: 5, rows: 10, holes: 10, fixedEnd: true, seed: 710 },
  { id: 'builtin-108', name: 'Vực nhỏ', cols: 5, rows: 11, holes: 12, fixedEnd: true, seed: 711 },
  { id: 'builtin-109', name: 'Sông dài', cols: 5, rows: 12, holes: 10, fixedEnd: true, seed: 712 },
  { id: 'builtin-110', name: 'Đồi thấp', cols: 6, rows: 9, holes: 6, fixedEnd: true, seed: 713 },
  { id: 'builtin-111', name: 'Ngọn đồi', cols: 6, rows: 9, holes: 12, fixedEnd: true, seed: 714 },
  { id: 'builtin-112', name: 'Tường thấp', cols: 6, rows: 10, holes: 8, fixedEnd: true, seed: 715 },
  { id: 'builtin-113', name: 'Bức tường', cols: 6, rows: 10, holes: 14, fixedEnd: true, seed: 716 },
  { id: 'builtin-114', name: 'Ma trận', cols: 7, rows: 9, holes: 16, fixedEnd: true, seed: 717 },
  { id: 'builtin-115', name: 'Chân núi', cols: 9, rows: 7, holes: 14, fixedEnd: true, seed: 718 },
  { id: 'builtin-116', name: 'Ô vuông kín', cols: 6, rows: 7, holes: 4, fixedEnd: true, seed: 719 },
  { id: 'builtin-117', name: 'Rối ren', cols: 6, rows: 7, holes: 10, fixedEnd: true, seed: 720 },
  { id: 'builtin-118', name: 'Khe núi', cols: 6, rows: 8, holes: 6, fixedEnd: true, seed: 721 },
  { id: 'builtin-119', name: 'Hầm tối', cols: 6, rows: 8, holes: 12, fixedEnd: true, seed: 722 },
  { id: 'builtin-120', name: 'Bàn cờ lớn', cols: 7, rows: 7, holes: 6, fixedEnd: true, seed: 723 },
  { id: 'builtin-121', name: 'Xoáy nước', cols: 7, rows: 7, holes: 14, fixedEnd: true, seed: 724 },
  { id: 'builtin-122', name: 'Đồng bằng', cols: 7, rows: 8, holes: 6, fixedEnd: true, seed: 725 },
  { id: 'builtin-123', name: 'Ngọn lửa', cols: 7, rows: 8, holes: 14, fixedEnd: true, seed: 726 },
  { id: 'builtin-124', name: 'Thành trì', cols: 8, rows: 8, holes: 8, fixedEnd: true, seed: 727 },
  { id: 'builtin-125', name: 'Cửa ngõ', cols: 8, rows: 8, holes: 16, fixedEnd: true, seed: 728 },

  { id: 'builtin-026', name: 'Bờ vực', cols: 8, rows: 9, holes: 12, fixedEnd: true, seed: 426 },
  { id: 'builtin-027', name: 'Xoáy ốc', cols: 8, rows: 9, holes: 14, fixedEnd: true, seed: 427 },
  { id: 'builtin-028', name: 'Then cài', cols: 9, rows: 9, holes: 14, fixedEnd: true, seed: 428 },
  { id: 'builtin-029', name: 'Trận đồ', cols: 9, rows: 10, holes: 16, fixedEnd: true, seed: 429 },
  { id: 'builtin-030', name: 'Một nét cuối cùng', cols: 9, rows: 10, holes: 15, fixedEnd: true, seed: 430 },

  { id: 'builtin-031', name: 'Vực sâu', cols: 9, rows: 11, holes: 16, fixedEnd: true, seed: 531 },
  { id: 'builtin-032', name: 'Gấp khúc', cols: 9, rows: 11, holes: 18, fixedEnd: true, seed: 532 },
  { id: 'builtin-033', name: 'Lưới nhện', cols: 10, rows: 10, holes: 16, fixedEnd: true, seed: 533 },
  { id: 'builtin-034', name: 'Đường hầm', cols: 10, rows: 11, holes: 18, fixedEnd: true, seed: 534 },
  { id: 'builtin-035', name: 'Nút thắt', cols: 10, rows: 11, holes: 20, fixedEnd: true, seed: 535 },
  { id: 'builtin-036', name: 'Bàn cờ vỡ', cols: 10, rows: 12, holes: 20, fixedEnd: true, seed: 536 },
  { id: 'builtin-037', name: 'Chân trời', cols: 11, rows: 11, holes: 20, fixedEnd: true, seed: 537 },
  { id: 'builtin-126', name: 'Đường ống dài', cols: 5, rows: 13, holes: 10, fixedEnd: true, seed: 800 },
  { id: 'builtin-127', name: 'Cầu treo', cols: 5, rows: 14, holes: 12, fixedEnd: true, seed: 801 },
  { id: 'builtin-128', name: 'Vách đá', cols: 6, rows: 11, holes: 10, fixedEnd: true, seed: 802 },
  { id: 'builtin-129', name: 'Bờ thành', cols: 6, rows: 12, holes: 12, fixedEnd: true, seed: 803 },
  { id: 'builtin-130', name: 'Rừng rậm', cols: 6, rows: 13, holes: 14, fixedEnd: true, seed: 804 },
  { id: 'builtin-131', name: 'Sông băng', cols: 6, rows: 14, holes: 16, fixedEnd: true, seed: 805 },
  { id: 'builtin-132', name: 'Đồng cỏ', cols: 7, rows: 10, holes: 12, fixedEnd: true, seed: 806 },
  { id: 'builtin-133', name: 'Bãi lầy', cols: 7, rows: 11, holes: 14, fixedEnd: true, seed: 807 },
  { id: 'builtin-134', name: 'Vịnh hẹp', cols: 7, rows: 12, holes: 16, fixedEnd: true, seed: 808 },
  { id: 'builtin-135', name: 'Eo biển', cols: 7, rows: 13, holes: 18, fixedEnd: true, seed: 809 },
  { id: 'builtin-136', name: 'Cao nguyên', cols: 7, rows: 14, holes: 20, fixedEnd: true, seed: 810 },
  { id: 'builtin-137', name: 'Sa mạc', cols: 8, rows: 10, holes: 14, fixedEnd: true, seed: 811 },
  { id: 'builtin-138', name: 'Ốc đảo', cols: 8, rows: 11, holes: 16, fixedEnd: true, seed: 812 },
  { id: 'builtin-139', name: 'Thung lũng', cols: 8, rows: 12, holes: 18, fixedEnd: true, seed: 813 },
  { id: 'builtin-140', name: 'Đèo cao', cols: 8, rows: 13, holes: 20, fixedEnd: true, seed: 814 },
  { id: 'builtin-141', name: 'Đỉnh núi', cols: 8, rows: 14, holes: 22, fixedEnd: true, seed: 815 },
  { id: 'builtin-142', name: 'Hồ nước', cols: 9, rows: 12, holes: 20, fixedEnd: true, seed: 816 },
  { id: 'builtin-143', name: 'Vực thẳm', cols: 9, rows: 13, holes: 22, fixedEnd: true, seed: 817 },
  { id: 'builtin-144', name: 'Bức màn', cols: 11, rows: 6, holes: 8, fixedEnd: true, seed: 818 },
  { id: 'builtin-145', name: 'Sàn rộng', cols: 12, rows: 6, holes: 10, fixedEnd: true, seed: 819 },
  { id: 'builtin-146', name: 'Nền đất', cols: 10, rows: 7, holes: 10, fixedEnd: true, seed: 820 },
  { id: 'builtin-147', name: 'Mặt hồ', cols: 11, rows: 7, holes: 12, fixedEnd: true, seed: 821 },
  { id: 'builtin-148', name: 'Cánh đồng', cols: 12, rows: 7, holes: 14, fixedEnd: true, seed: 822 },
  { id: 'builtin-149', name: 'Bãi cát', cols: 10, rows: 8, holes: 12, fixedEnd: true, seed: 823 },
  { id: 'builtin-150', name: 'Rặng núi', cols: 11, rows: 8, holes: 14, fixedEnd: true, seed: 824 },
  { id: 'builtin-151', name: 'Chân đồi', cols: 12, rows: 8, holes: 16, fixedEnd: true, seed: 825 },
  { id: 'builtin-152', name: 'Đồng bằng lớn', cols: 12, rows: 9, holes: 18, fixedEnd: true, seed: 826 },
  { id: 'builtin-153', name: 'Cửa nhỏ', cols: 8, rows: 9, holes: 6, fixedEnd: true, seed: 827 },
  { id: 'builtin-154', name: 'Ô vuông rộng', cols: 9, rows: 9, holes: 8, fixedEnd: true, seed: 828 },
  { id: 'builtin-155', name: 'Bậc cao rộng', cols: 9, rows: 10, holes: 10, fixedEnd: true, seed: 829 },
  { id: 'builtin-156', name: 'Vòng cung', cols: 9, rows: 11, holes: 10, fixedEnd: true, seed: 830 },
  { id: 'builtin-157', name: 'Mê trận nhỏ', cols: 10, rows: 10, holes: 8, fixedEnd: true, seed: 831 },
  { id: 'builtin-158', name: 'Mê trận lớn', cols: 10, rows: 10, holes: 22, fixedEnd: true, seed: 832 },
  { id: 'builtin-159', name: 'Hành lang chéo', cols: 10, rows: 11, holes: 14, fixedEnd: true, seed: 833 },
  { id: 'builtin-160', name: 'Bờ rào', cols: 10, rows: 12, holes: 14, fixedEnd: true, seed: 834 },
  { id: 'builtin-161', name: 'Tường thành', cols: 11, rows: 11, holes: 12, fixedEnd: true, seed: 835 },
  { id: 'builtin-162', name: 'Thành trì lớn', cols: 11, rows: 11, holes: 24, fixedEnd: true, seed: 836 },
  { id: 'builtin-163', name: 'Khe sâu', cols: 6, rows: 11, holes: 18, fixedEnd: true, seed: 837 },
  { id: 'builtin-038', name: 'Thiên la', cols: 11, rows: 12, holes: 22, fixedEnd: true, seed: 538 },
  { id: 'builtin-039', name: 'Địa võng', cols: 12, rows: 12, holes: 24, fixedEnd: true, seed: 539 },
  { id: 'builtin-040', name: 'Tuyệt bút', cols: 12, rows: 14, holes: 28, fixedEnd: true, seed: 540 },

  // 41–50: board đã chạm trần 12×14 nên độ khó tăng bằng hình dạng —
  // khoét nhiều hơn để tạo hành lang hẹp và ngã rẽ giả.
  { id: 'builtin-041', name: 'Rạn nứt', cols: 10, rows: 13, holes: 22, fixedEnd: true, seed: 641 },
  { id: 'builtin-042', name: 'Sương mù', cols: 11, rows: 13, holes: 24, fixedEnd: true, seed: 642 },
  { id: 'builtin-043', name: 'Bát quái', cols: 11, rows: 13, holes: 28, fixedEnd: true, seed: 643 },
  { id: 'builtin-044', name: 'Kẽ hở', cols: 12, rows: 13, holes: 26, fixedEnd: true, seed: 644 },
  { id: 'builtin-045', name: 'Trùng vây', cols: 12, rows: 13, holes: 30, fixedEnd: true, seed: 645 },
  { id: 'builtin-046', name: 'Lạc lối', cols: 10, rows: 14, holes: 26, fixedEnd: true, seed: 646 },
  { id: 'builtin-047', name: 'Xích sắt', cols: 11, rows: 14, holes: 28, fixedEnd: true, seed: 647 },
  { id: 'builtin-048', name: 'Cửa tử', cols: 11, rows: 14, holes: 32, fixedEnd: true, seed: 648 },
  { id: 'builtin-049', name: 'Thiên võng', cols: 12, rows: 14, holes: 32, fixedEnd: true, seed: 649 },
  { id: 'builtin-050', name: 'Vô cực', cols: 12, rows: 14, holes: 36, fixedEnd: true, seed: 650 },
  { id: 'builtin-164', name: 'Vực đêm', cols: 11, rows: 12, holes: 12, fixedEnd: true, seed: 900 },
  { id: 'builtin-165', name: 'Bóng tối vây', cols: 11, rows: 12, holes: 16, fixedEnd: true, seed: 901 },
  { id: 'builtin-166', name: 'Gông xiềng', cols: 11, rows: 12, holes: 20, fixedEnd: true, seed: 902 },
  { id: 'builtin-167', name: 'Nanh vuốt', cols: 11, rows: 12, holes: 26, fixedEnd: true, seed: 903 },
  { id: 'builtin-168', name: 'Tử địa', cols: 11, rows: 12, holes: 30, fixedEnd: true, seed: 904 },
  { id: 'builtin-169', name: 'Đại địa', cols: 12, rows: 12, holes: 14, fixedEnd: true, seed: 905 },
  { id: 'builtin-170', name: 'Hắc long', cols: 12, rows: 12, holes: 20, fixedEnd: true, seed: 906 },
  { id: 'builtin-171', name: 'Ma trận đen', cols: 12, rows: 12, holes: 26, fixedEnd: true, seed: 907 },
  { id: 'builtin-172', name: 'Cửu trùng', cols: 12, rows: 12, holes: 32, fixedEnd: true, seed: 908 },
  { id: 'builtin-173', name: 'Vực không đáy', cols: 12, rows: 12, holes: 34, fixedEnd: true, seed: 909 },
  { id: 'builtin-174', name: 'Trường thành', cols: 12, rows: 14, holes: 16, fixedEnd: true, seed: 910 },
  { id: 'builtin-175', name: 'Diệt vong', cols: 12, rows: 14, holes: 22, fixedEnd: true, seed: 911 },
  { id: 'builtin-176', name: 'Hư vô', cols: 12, rows: 14, holes: 38, fixedEnd: true, seed: 912 },
  { id: 'builtin-177', name: 'Vách ngăn', cols: 10, rows: 13, holes: 12, fixedEnd: true, seed: 913 },
  { id: 'builtin-178', name: 'Rừng gai', cols: 10, rows: 13, holes: 16, fixedEnd: true, seed: 914 },
  { id: 'builtin-179', name: 'Sương độc', cols: 10, rows: 13, holes: 20, fixedEnd: true, seed: 915 },
  { id: 'builtin-180', name: 'Địa ngục', cols: 10, rows: 13, holes: 26, fixedEnd: true, seed: 916 },
  { id: 'builtin-181', name: 'Vực sâu thẳm', cols: 10, rows: 13, holes: 30, fixedEnd: true, seed: 917 },
  { id: 'builtin-182', name: 'Bức tử', cols: 11, rows: 13, holes: 14, fixedEnd: true, seed: 918 },
  { id: 'builtin-183', name: 'Ngục tối', cols: 11, rows: 13, holes: 18, fixedEnd: true, seed: 919 },
  { id: 'builtin-184', name: 'Yêu tinh', cols: 11, rows: 13, holes: 32, fixedEnd: true, seed: 920 },
  { id: 'builtin-185', name: 'Cửa địa ngục', cols: 11, rows: 13, holes: 34, fixedEnd: true, seed: 921 },
  { id: 'builtin-186', name: 'Chiến trường', cols: 12, rows: 13, holes: 14, fixedEnd: true, seed: 922 },
  { id: 'builtin-187', name: 'Ma quái', cols: 12, rows: 13, holes: 18, fixedEnd: true, seed: 923 },
  { id: 'builtin-188', name: 'Phong ấn', cols: 12, rows: 13, holes: 34, fixedEnd: true, seed: 924 },
  { id: 'builtin-189', name: 'Vực tà', cols: 12, rows: 13, holes: 36, fixedEnd: true, seed: 925 },
  { id: 'builtin-190', name: 'Trấn ải', cols: 10, rows: 14, holes: 12, fixedEnd: true, seed: 926 },
  { id: 'builtin-191', name: 'Lôi đài', cols: 10, rows: 14, holes: 16, fixedEnd: true, seed: 927 },
  { id: 'builtin-192', name: 'Băng giá', cols: 10, rows: 14, holes: 20, fixedEnd: true, seed: 928 },
  { id: 'builtin-193', name: 'Hỏa ngục', cols: 10, rows: 14, holes: 28, fixedEnd: true, seed: 929 },
  { id: 'builtin-194', name: 'Tận thế', cols: 10, rows: 14, holes: 32, fixedEnd: true, seed: 930 },
  { id: 'builtin-195', name: 'Bão tố', cols: 11, rows: 14, holes: 14, fixedEnd: true, seed: 931 },
  { id: 'builtin-196', name: 'Ám ảnh', cols: 11, rows: 14, holes: 18, fixedEnd: true, seed: 932 },
  { id: 'builtin-197', name: 'Ma vương', cols: 11, rows: 14, holes: 34, fixedEnd: true, seed: 933 },
  { id: 'builtin-198', name: 'Kết cục', cols: 11, rows: 14, holes: 36, fixedEnd: true, seed: 934 },
  { id: 'builtin-199', name: 'Cột trụ cuối', cols: 9, rows: 14, holes: 10, fixedEnd: true, seed: 935 },
  { id: 'builtin-200', name: 'Tháp canh cuối', cols: 9, rows: 14, holes: 14, fixedEnd: true, seed: 936 },
  { id: 'builtin-201', name: 'Hành lang tối', cols: 9, rows: 14, holes: 18, fixedEnd: true, seed: 937 },
  { id: 'builtin-202', name: 'Đường cùng', cols: 9, rows: 14, holes: 22, fixedEnd: true, seed: 938 },
  { id: 'builtin-203', name: 'Bức bách', cols: 9, rows: 14, holes: 26, fixedEnd: true, seed: 939 },
  { id: 'builtin-204', name: 'Ngõ cụt sinh tử', cols: 9, rows: 14, holes: 30, fixedEnd: true, seed: 940 },
  { id: 'builtin-205', name: 'Sảnh rộng', cols: 12, rows: 11, holes: 10, fixedEnd: true, seed: 941 },
  { id: 'builtin-206', name: 'Đại sảnh tối', cols: 12, rows: 11, holes: 14, fixedEnd: true, seed: 942 },
  { id: 'builtin-207', name: 'Cung điện đổ nát', cols: 12, rows: 11, holes: 18, fixedEnd: true, seed: 943 },
  { id: 'builtin-208', name: 'Thánh địa', cols: 12, rows: 11, holes: 22, fixedEnd: true, seed: 944 },
  { id: 'builtin-209', name: 'Vương triều suy tàn', cols: 12, rows: 11, holes: 26, fixedEnd: true, seed: 945 },
  { id: 'builtin-210', name: 'Nét vẽ cuối cùng', cols: 12, rows: 11, holes: 30, fixedEnd: true, seed: 946 },
];

/**
 * Chỉ sinh những spec chưa có level tương ứng trong bộ đã commit; spec nào đã
 * có thì tái dùng nguyên vẹn. Nhờ khớp theo id (không theo vị trí), chèn màn
 * mới vào giữa campaign không làm churn màn cũ.
 *
 * `regen` ép sinh lại một số id cụ thể; `regenAll` dựng lại toàn bộ từ đầu —
 * cả hai đều làm ĐỔI NỘI DUNG màn cũ, chỉ dùng khi thật sự muốn.
 */
function buildCampaign(
  keep: readonly Level[],
  opts: { regen: ReadonlySet<string>; regenAll: boolean },
): Level[] {
  const committed = new Map(keep.map((lv) => [lv.id, lv]));
  const reused = new Map<string, Level>();
  if (!opts.regenAll) {
    for (const spec of CAMPAIGN) {
      const prior = committed.get(spec.id);
      if (prior && !opts.regen.has(spec.id)) reused.set(spec.id, prior);
    }
  }

  // Chặn trùng ngay lúc sinh: khoá bất biến qua xoay/lật/đảo chiều.
  // Nạp sẵn khoá của mọi màn được giữ lại, kể cả màn đứng sau trong campaign.
  const seen = new Set([...reused.values()].map(canonicalKey));
  const out: Level[] = [];
  let rejected = 0;

  CAMPAIGN.forEach((spec) => {
    const prior = reused.get(spec.id);
    if (prior) {
      out.push({ ...prior });
      return;
    }

    let gen = null;
    // Seed cố định để build lặp lại được; nhích seed nếu trượt hoặc bị trùng.
    for (let bump = 0; bump < 60 && !gen; bump += 1) {
      const candidate = generateLevel({
        cols: spec.cols,
        rows: spec.rows,
        seed: spec.seed + bump * 7919,
        holes: spec.holes,
        fixedEnd: spec.fixedEnd,
        attempts: 40,
        id: spec.id,
        name: spec.name,
      });
      if (!candidate) continue;
      if (seen.has(canonicalKey(candidate.level))) {
        rejected += 1;
        continue;
      }
      gen = candidate;
    }
    if (!gen) throw new Error(`Không sinh được ${spec.id} (${spec.name})`);
    verify(gen.level);
    seen.add(canonicalKey(gen.level));
    out.push(gen.level);
    console.error(
      `${spec.id} ${spec.name.padEnd(18)} ${spec.cols}x${spec.rows} ` +
        `ô=${gen.level.solution?.length} cua=${gen.turns} lui=${gen.backtracks} ` +
        `${gen.level.difficulty}`,
    );
  });

  console.error(`\nGiữ nguyên ${reused.size} màn, sinh mới ${out.length - reused.size} màn.`);
  if (rejected > 0) console.error(`(đã loại ${rejected} ứng viên vì trùng với màn đã có)`);

  const dups = findDuplicates(out);
  if (dups.length > 0) {
    const names = dups.map((g) => g.map((l) => l.id).join('='));
    throw new Error(`Vẫn còn level trùng nhau: ${names.join(', ')}`);
  }
  const ids = out.map((l) => l.id);
  if (new Set(ids).size !== ids.length) throw new Error('Có id bị lặp trong CAMPAIGN');
  return out;
}

function emitBuiltinModule(levels: readonly Level[]): string {
  const body = levels
    .map((lv) => {
      const rows = toAscii(lv)
        .map((r) => `      '${r}',`)
        .join('\n');
      const solution = (lv.solution ?? []).join(', ');
      return [
        '  defineLevel({',
        `    id: '${lv.id}',`,
        `    name: '${lv.name.replace(/'/g, "\\'")}',`,
        '    rows: [',
        rows,
        '    ],',
        `    start: ${lv.start},`,
        `    end: ${lv.end === null ? 'null' : lv.end},`,
        `    difficulty: '${lv.difficulty ?? 'medium'}',`,
        `    solution: [${solution}],`,
        '  }),',
      ].join('\n');
    })
    .join('\n');

  return `// SINH TỰ ĐỘNG bởi scripts/gen-levels.ts --campaign — đừng sửa tay.
// Chạy lại: npm run gen -- --campaign
import type { Level } from '../core/types.ts';
import { defineLevel } from './defineLevel.ts';

export const BUILTIN_LEVELS: readonly Level[] = [
${body}
];

export const BUILTIN_ORDER: readonly string[] = BUILTIN_LEVELS.map((l) => l.id);

export const getBuiltinLevel = (id: string): Level | null =>
  BUILTIN_LEVELS.find((l) => l.id === id) ?? null;
`;
}

// ---------------------------------------------------------------- main

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  if (args.campaign) {
    const levels = buildCampaign(BUILTIN_LEVELS, {
      regen: new Set(args.regen),
      regenAll: args.regenAll,
    });
    const target = args.out ?? 'src/levels/builtin.ts';
    writeFileSync(target, emitBuiltinModule(levels), 'utf8');
    console.error(`\nĐã ghi ${levels.length} level vào ${target}`);
    return;
  }

  const levels: Level[] = [];
  let seed = args.seed;
  let guard = 0;
  while (levels.length < args.count && guard < args.count * 60) {
    guard += 1;
    const gen = generateLevel({
      cols: args.cols,
      rows: args.rows,
      seed,
      holes: args.holes,
      fixedEnd: args.fixedEnd,
      trimEnds: args.trimEnds,
      id: `custom-gen-${seed}`,
      name: `${args.cols}×${args.rows} #${levels.length + 1}`,
    });
    seed += 1;
    if (!gen) continue;
    verify(gen.level);
    levels.push(gen.level);
    if (args.pretty) {
      console.error(`\n${gen.level.id} (${gen.level.difficulty}, ${gen.turns} khúc cua)`);
      for (const row of toAscii(gen.level)) console.error(`  ${row}`);
    }
  }

  if (levels.length < args.count) {
    console.error(`Cảnh báo: chỉ sinh được ${levels.length}/${args.count} level.`);
  }

  const json = JSON.stringify({ version: 1, levels }, null, 2);
  if (args.out) {
    writeFileSync(args.out, json, 'utf8');
    console.error(`Đã ghi ${levels.length} level vào ${args.out}`);
  } else {
    console.log(json);
  }
}

main();
