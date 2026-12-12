# Mô hình dữ liệu (cơ sở dữ liệu game)

> Dữ liệu của game nằm ở hai nơi. **Content** là các định nghĩa tĩnh lưu trong `data/*.json`, chỉ đọc. **State** là trạng thái mô phỏng, nằm trong bộ nhớ và được ghi ra file save.
> Không cần SQL server: state là các bảng trong bộ nhớ, lưu bằng snapshot JSON.
> Bản tóm tắt thiết kế: `docs/DESIGN.md`. Chỉ phần **Lớp 1 (v1)** được làm ngay, các phần khác ghi rõ lớp.

## 1. Nguyên tắc

| Nguyên tắc | Lý do |
|---|---|
| Tham chiếu bằng **id**, không giữ con trỏ đối tượng | Save/load đơn giản, mô phỏng tất định |
| State dùng id số nguyên tăng dần cho từng bảng (`WORLD.next_id`). Content dùng id chuỗi có namespace (`building.house`) | Id chuỗi đọc được, đồng thời là khóa để gắn sprite sau này |
| Simulation **không** chứa màu hay sprite. Renderer tra `def_id` sang hình | Đổi từ chấm sang sprite mà không đụng logic |
| Không xóa dân đã chết, chỉ đặt `death_tick` | Cần cho gia phả, sử biên niên, kế thừa |
| Giá trị suy ra được thì không lưu, ví dụ sức chứa kho, dân số, hài lòng trung bình | Tránh dữ liệu lệch nhau; chỉ cache khi cần hiệu năng |
| Mọi ngẫu nhiên lấy từ `WORLD.rng_state` | Cùng seed và cùng thao tác thì ra cùng kết quả, dễ test |
| File save có `save_version` và hàm migrate | Thêm lớp mới mà không làm hỏng save cũ |

## 2. Content: định nghĩa tĩnh (`data/`)

| Bảng | Khóa | Trường chính | Lớp |
|---|---|---|---|
| `terrain_def` | `terrain.*` (biển sâu/nông, nước ngọt sâu/nông, mạch nước, cát, đất, cỏ, sét, bùn, đá gốc, núi, vách, hang + ô tài nguyên) | `walkable`, `buildable`, `base_resource`, `base_amount`, `regen_seasons`, `refill`, `hardness`, `move_cost` (tick để bước vào ô; từ codex, ô tài nguyên lấy theo nền khi cạn) | 1 |
| `worldgen` | `data/worldgen.json` | Tham số sinh bản đồ của riêng game (độ dốc tây→đông, dải núi, hồ, độ ẩm, độ phủ theo độ hiếm). Ngưỡng độ cao, độ rộng cát, luật mọc và kiểm tra lấy từ codex | 1 |
| `resource_def` | `res.*` (wood, stone, berries, grain, fish, meat, herbs, ore, wreck_debris) | `edible`, `nutrition`, `spoil_per_day`, `food_group` | 1 |
| `building_def` | `building.*` | `size`, `cost{res:qty}`, `build_days`, `housing`, `storage{res:cap}`, `job_slots{job:n}`, `unlock`, `defense` (phòng thủ biên giới, ví dụ tháp canh), `spoil_mult{res:x}` (kho bảo quản, ví dụ kho lúa), `rat_proof`, `field` (ruộng có vòng đời cây trồng), `unlock_tech`, `upgrades_to` + `upgrade_cost` + `upgrade_days` (nâng cấp nhà tại chỗ, cùng kích thước), `firewood_mult`, `health_regen_bonus` (bậc nhà ở), `flock_cap` (chuồng: số gà tối đa) | 1 |
| `tech_def` | `tech.*` (`data/techs.json`) | `kind` (technique / research), `requires[]`, `counters{key:n}`, `points`, `text`, `effects` (crop_fertility, event_chance, drought_immune, near_water_yield, spoil_mult_all, building_storage, building_spoil, tool_durability) | P4 |
| `crop_def` | `crop.*` (`data/crops.json`) | `output` (resource), `sow_seasons[]`, `grow_days`, `yield`, `fertility` (± mỗi vụ), `hardy` (lớn cả mùa đông ×0,5), `frost_safe` | 1 |
| `job_def` | `job.*` | `kind` (gather / build / produce / guard / craft / farm / research / herd), `workplace` (building_def), `fallback` (nghề làm tạm khi không có chỗ làm, ví dụ nông dân → hái lượm), `inputs{res:qty}`, `input_any{res:qty}` (một trong các thứ, lấy loại còn nhiều nhất, ví dụ cá hoặc thịt), `outputs{res:qty}`, `stock_target` (dừng khi kho đầu ra đạt mức này, ví dụ bột 40), `stock_target_days` (nghề hái: dừng khi kho đủ số ngày ăn của cả làng, ví dụ quả mọng 2; bỏ qua khi đói), `skill_curve` | 1 |
| `need_def` | `need.*` (food, shelter, safety, joy) | `decay_per_day`, `critical`, `weight` | 1 |
| `trait_def` | `trait.*` | `modifiers{stat:delta}`, `heritable_chance` | 1 |
| `event_def` | `event.*` | `weight`, `conditions` (`per_season`), `effects` (`spawn_terrain`), `log_text` | 1 |
| `monster_def` | `monster.*` | `power`, `attack_rate`, `loot`, `hero_title` (danh hiệu khi diệt) | 1 (tối giản) |
| `tech_def` | `tech.*` | `requires`, `cost`, `unlocks[]` | 2+ |
| `item_def` | `item.*` | `kind` (weapon / tool), `cost`, `work_ticks`, `workshop` (lò rèn / xưởng mộc), `power` (vũ khí), `jobs[]`, `work_mult`, `durability`, `tier` (công cụ) | 2 (thợ rèn), P3 (công cụ) |
| `law_def` | `law.*` | `effects`, `attitude{faction/job:±}`, `enforcers_needed`, `min_stage` | Luật |
| `faction_def` | `faction.*` | `goals`, `rivals[]`, `unlock` | Phe phái |
| `government_def` | `gov.*` | `decision_speed`, `modifiers` | Phe phái |

## 3. State: các bảng runtime

### Lớp 1 (v1)

| Bảng | Khóa | Trường | Ghi chú |
|---|---|---|---|
| `WORLD` | singleton | `save_version, seed, rng_state, tick, stage, width, height, next_id, fired_once[], drought_days, drought_run, dried[], famine` | `famine`: kho dưới vài ngày ăn, người làm nghề không ra thức ăn đi hái lượm. `dried`: ô suối nông đã cạn thành bùn do hạn (codex i08), có nước lại khi hết hạn. `stage`: survival / village / town / city. `day/season/year/hour` suy ra từ `tick` (`src/sim/time.ts`). `fired_once`: sự kiện chỉ xảy ra một lần |
| `TILE` | `(x, y)` | `terrain_id, zone_id, building_id?, resource_amount` | Lưu thành mảng phẳng, chỉ số `y*width+x` |
| `ZONE` | `id` | `danger, monster_def_id?, monster_strength, status, cleared_tick?, clear_progress, squad[], cx, cy, coastal?` | `coastal`: đồng bằng ven biển (độ sâu từ biển ≤ `map.safe_depth`), danger 0, dọn sẵn từ đầu và không bao giờ bị quái chiếm lại. `status`: hidden / discovered / clearing / cleared (vùng đã dọn mà không có công trình có thể bị quái tái chiếm: quay về discovered, danger +1). Ô thuộc vùng chưa dọn thì không xây được. Dọn vùng: cử ≥ `monster_strength` lính (`squad` = id dân), tiến độ `clear_progress` 0–1 trong `danger × days_per_danger` ngày |
| `STOCK` | `resource_id` | `amount` | Sức chứa suy ra từ `storage` của các kho đang hoạt động |
| `BUILDING` | `id` | `def_id, x, y, status, build_progress, condition, built_tick, field?, upgrade_to?, flock?` | `status`: planned / constructing / active / damaged / ruined. `flock {hens, tended_day}`: đàn gà trong chuồng (`src/sim/livestock.ts`, `config.livestock`). `upgrade_to`: đang nâng cấp tại chỗ (thợ xây làm, `build_progress` chạy lại từ 0, người ở không phải dọn ra). Đột kích / sự kiện trừ `condition`: < 0.5 → damaged (vẫn hoạt động), 0 → ruined (ngừng hoạt động, mất chỗ ở / kho / chỗ làm). Sửa tốn 33% / 66% giá xây (`config.repair`) |
| `VILLAGER` | `id` | `name, birth_tick, death_tick?, sex, job_id?, emergency_job?, home_id?, workplace_id?, x, y, health, origin, generation, renown, move_progress?` | `emergency_job`: nghề đứng thay khi khẩn cấp (công trình chờ mà không có thợ xây, cần công cụ mà không có thợ làm); `job_id` của người chơi giữ nguyên và quay lại khi hết khẩn cấp. `move_progress`: số tick đã đi dồn cho ô kế tiếp (chi phí di chuyển). `origin`: founder (người đắm tàu) / native (sinh ra ở đây). `renown` tích từ dọn vùng / đẩy lui đột kích |
| `FIELD` (lồng trong `BUILDING.field`) | `building_id` | `plan, stage, crop_id?, growth, fertility, work, yield_mult, ripe_amount, harvest_rate, ripe_days, tended_day, last_crop?, fenced` | `stage`: fallow → plowed → growing → ripe. `plan`: crop id hoặc `auto` (luân canh). `src/sim/farming.ts` |
| `PROGRESS` | singleton (`GameState.progress`) | `counters{}, unlocked[], research?, research_points{}, knowledge` | Bộ đếm hoạt động (`gathered.res.*`, `harvests`, `harvest.crop.*`, `made.tool`, `made.<xưởng>`). `src/sim/tech.ts`, `tech_effects.ts` |
| `VILLAGER_NEED` | `(villager_id, need_id)` | `value` (0–100) | Mức hài lòng suy ra từ need × weight |
| `VILLAGER_TRAIT` | `(villager_id, trait_id)` | – | |
| `VILLAGER_SKILL` | `(villager_id, job_id)` | `level, xp` | Lớp 1 dùng để tính năng suất; lớp Thế hệ dùng cho truyền nghề |
| `TASK` | `villager_id` | `kind, target_x, target_y, target_building_id?, item_def_id?, progress` | Việc đang làm (gather / build / produce / craft / guard / rest). `item_def_id`: món đang rèn (đã trả nguyên liệu). Mỗi dân có tối đa 1 việc |
| `EVENT_LOG` | `id` | `tick, event_def_id?, text, importance, villager_id?, building_id?, zone_id?` | Dòng nhật ký ở góc màn hình. `importance` cao thì có thể đưa vào sử biên niên |

### Lớp 2 (đã làm): thợ rèn, vũ khí, anh hùng

| Bảng | Khóa | Trường | Ghi chú |
|---|---|---|---|
| `ITEM` | `id` | `def_id, quality, owner_villager_id?, made_tick, durability?` | Vũ khí hoặc công cụ (mỗi dân tối đa 1 món mỗi loại). Công cụ: `durability` = giờ làm còn lại (= `item_def.durability × quality`), mòn 1/giờ làm đúng nghề, về 0 thì vỡ. Vũ khí: `owner_villager_id = null` là đang nằm trong kho. Sức mạnh = `item_def.power × quality`; `quality = 1 + cấp kỹ năng thợ rèn × 0.1` |
| `HERO` | `villager_id` | `title, since_tick` | Dân có `renown ≥ renown_to_hero` thành anh hùng: +sức mạnh, +joy cho cả làng. Vũ khí vẫn lấy qua `ITEM.owner_villager_id` |

Sức mạnh một lính = `base_soldier_power + sức mạnh vũ khí + thưởng anh hùng`. Dọn vùng cần tổng sức mạnh ≥ `monster_strength`; phòng thủ biên giới = sức mạnh lính ở nhà × `defense_per_power` + tháp canh.

### Lớp sau

| Hệ thống | Bảng | Khóa | Trường |
|---|---|---|---|
| Thế hệ | `VILLAGER` (+cột) | – | `mother_id?, father_id?, is_notable` |
| | `RELATIONSHIP` | `(a_id, b_id, kind)` | `kind`: spouse / friend / rival / mentor, `since_tick` |
| | `CHRONICLE_ENTRY` | `id` | `year, title, text, source_log_id?` |
| | `MONUMENT` | `building_id` | `chronicle_entry_id, unity_bonus` |
| | `POP_GROUP` | `id` | `job_id, faction_id?, age_band, count, avg_satisfaction`: dân thường gộp theo nhóm khi lên cấp thành phố |
| Mở khóa | `UNLOCK` | `tech_def_id` | `unlocked_tick` |
| Thám hiểm & chiến đấu | `EXPEDITION` | `id` | `target_zone_id, status, depart_tick, return_tick, result_log_id?` |
| | `EXPEDITION_MEMBER` | `(expedition_id, villager_id)` | `role` |
| | `SEA_MONSTER` | singleton | `zone_id, status, attitude` (bị coi là kẻ thù / thần biển, do phe phái quyết định) |
| Luật | `LAW` | `law_def_id` | `enacted_tick, enforcement` (0–1, phụ thuộc số lính và quan tòa) |
| Phe phái | `FACTION` | `faction_def_id` | `influence, loyalty, leader_villager_id?, status` (open / underground / split) |
| | `FACTION_DEMAND` | `id` | `faction_def_id, kind, target_ref, deadline_tick, status` |
| | `VILLAGER` (+cột) | – | `faction_id?` |
| | `GOVERNMENT` | singleton | `gov_def_id, since_tick` |

## 4. Sơ đồ quan hệ

### 4.1 Lớp 1 (v1)

![ER Lớp 1](img/er_1.png)

```mermaid
erDiagram
    WORLD ||--|{ TILE : "lưới bản đồ"
    WORLD ||--|{ ZONE : "chia vùng"
    WORLD ||--|{ STOCK : "kho chung"
    ZONE ||--|{ TILE : "gồm"
    ZONE }o--o| MONSTER_DEF : "quái canh"
    TILE }o--|| TERRAIN_DEF : "loại đất"
    TILE }o--o| BUILDING : "bị chiếm bởi (nhà nhiều ô)"
    BUILDING }o--|| BUILDING_DEF : "là loại"
    STOCK }o--|| RESOURCE_DEF : "của tài nguyên"
    VILLAGER }o--o| BUILDING : "ở (home)"
    VILLAGER }o--o| BUILDING : "làm tại (workplace)"
    VILLAGER }o--o| JOB_DEF : "nghề"
    VILLAGER ||--|{ VILLAGER_NEED : "có nhu cầu"
    VILLAGER_NEED }o--|| NEED_DEF : "loại"
    VILLAGER ||--o{ VILLAGER_TRAIT : "tính cách"
    VILLAGER_TRAIT }o--|| TRAIT_DEF : "loại"
    VILLAGER ||--o{ VILLAGER_SKILL : "kỹ năng"
    VILLAGER_SKILL }o--|| JOB_DEF : "theo nghề"
    VILLAGER ||--o| TASK : "đang làm"
    TASK }o--o| BUILDING : "nhắm tới"
    EVENT_LOG }o--o| EVENT_DEF : "sinh từ"
    EVENT_LOG }o--o| VILLAGER : "nhắc tới"
    JOB_DEF }o--|| BUILDING_DEF : "làm tại loại"

    WORLD {
        int save_version
        int seed
        int rng_state
        int tick
        string season
        int year
        string stage
    }
    TILE {
        int x PK
        int y PK
        string terrain_id FK
        int zone_id FK
        int building_id FK "nullable"
        int resource_amount
    }
    ZONE {
        int id PK
        int danger
        string monster_def_id FK "nullable"
        int monster_strength
        string status "hidden|discovered|clearing|cleared"
        float clear_progress
        int_list squad "villager ids"
    }
    STOCK {
        string resource_id PK
        int amount
    }
    BUILDING {
        int id PK
        string def_id FK
        int x
        int y
        string status
        float build_progress
        float condition
    }
    VILLAGER {
        int id PK
        string name
        int birth_tick
        int death_tick "nullable"
        string job_id FK
        int home_id FK
        int workplace_id FK
        int health
        string origin "founder|native"
        int generation
    }
    VILLAGER_NEED {
        int villager_id PK
        string need_id PK
        int value "0-100"
    }
    TASK {
        int villager_id PK
        string kind
        int target_x
        int target_y
        float progress
    }
    EVENT_LOG {
        int id PK
        int tick
        string text
        int importance
    }
```

### 4.2 Lớp sau: thế hệ, thám hiểm, luật, phe phái

![ER lớp sau](img/er_2.png)

```mermaid
erDiagram
    VILLAGER o|--o{ VILLAGER : "mẹ/cha của"
    VILLAGER ||--o{ RELATIONSHIP : "quan hệ"
    VILLAGER ||--o| HERO : "trở thành"
    VILLAGER }o--o| FACTION : "thuộc phe"
    VILLAGER ||--o{ EXPEDITION_MEMBER : "tham gia"
    VILLAGER ||--o{ ITEM : "sở hữu"
    ITEM }o--|| ITEM_DEF : "loại"
    EXPEDITION ||--|{ EXPEDITION_MEMBER : "gồm"
    EXPEDITION }o--|| ZONE : "tới vùng"
    EXPEDITION |o--o| EVENT_LOG : "kết quả"
    EVENT_LOG |o--o| CHRONICLE_ENTRY : "được ghi sử"
    MONUMENT |o--|| CHRONICLE_ENTRY : "tưởng niệm"
    MONUMENT ||--|| BUILDING : "là công trình"
    FACTION ||--|| FACTION_DEF : "định nghĩa"
    FACTION |o--o| VILLAGER : "lãnh đạo"
    FACTION ||--o{ FACTION_DEMAND : "yêu sách"
    LAW ||--|| LAW_DEF : "định nghĩa"
    LAW_DEF }o--o{ FACTION_DEF : "phe thích/ghét"
    GOVERNMENT ||--|| GOVERNMENT_DEF : "thể chế"
    SEA_MONSTER ||--|| ZONE : "canh giữ"
    UNLOCK ||--|| TECH_DEF : "đã mở"
    POP_GROUP }o--|| JOB_DEF : "nghề"
    POP_GROUP }o--o| FACTION : "phe"

    VILLAGER {
        int id PK
        int mother_id FK "nullable"
        int father_id FK "nullable"
        string faction_id FK "nullable"
        bool is_notable
    }
    RELATIONSHIP {
        int a_id PK
        int b_id PK
        string kind PK "spouse|friend|rival|mentor"
        int since_tick
    }
    FACTION {
        string faction_def_id PK
        int influence
        int loyalty
        int leader_villager_id FK
        string status "open|underground|split"
    }
    FACTION_DEMAND {
        int id PK
        string faction_def_id FK
        string kind
        string target_ref
        int deadline_tick
        string status
    }
    LAW {
        string law_def_id PK
        int enacted_tick
        float enforcement
    }
    EXPEDITION {
        int id PK
        int target_zone_id FK
        string status
        int depart_tick
        int return_tick
    }
    SEA_MONSTER {
        int zone_id FK
        string status
        string attitude "enemy|god"
    }
    POP_GROUP {
        int id PK
        string job_id FK
        string age_band
        int count
        float avg_satisfaction
    }
```

## 5. Luồng đọc/ghi mỗi tick (v1)

| Hệ thống (theo thứ tự) | Đọc | Ghi |
|---|---|---|
| 1. Thời gian | `WORLD` | `tick, day, season, year` |
| 2. Nhu cầu (+ củi sưởi) | `VILLAGER_NEED`, `need_def`, `STOCK` (gỗ, mảnh vỡ tàu), mùa | `VILLAGER_NEED.value`, `VILLAGER.health`, `STOCK` (đốt củi thu/đông; hết củi → lạnh) |
| 3. Phân việc | `VILLAGER`, `BUILDING`, `job_def`, `STOCK` | `TASK`, `VILLAGER.job_id/workplace_id` |
| 4. Thực hiện việc | `TASK`, `TILE`, `VILLAGER_SKILL` | `STOCK`, `TILE.resource_amount`, `BUILDING.build_progress`, `VILLAGER.x/y` |
| 3b. Kho vũ khí | `ITEM`, `VILLAGER.job_id`, `HERO` | `ITEM.owner_villager_id` (lính nhận vũ khí tốt nhất, anh hùng trước) |
| 3c. Công cụ | `ITEM` (tool), `VILLAGER.job_id`, `VILLAGER_SKILL` | `ITEM.owner_villager_id` (công cụ tốt nhất cho người giỏi nhất đúng nghề; đổi nghề thì trả lại) |
| 4a. Chế tạo (trong bước 4) | `TASK.item_def_id`, `STOCK`, `item_def.workshop` | `STOCK` (trả khi bắt đầu; công cụ không lấn phần gỗ dự trữ), `ITEM` (khi xong). Lò rèn: vũ khí trước rồi công cụ sắt; xưởng mộc: công cụ gỗ/đá |
| 4b. Quân sự (dọn vùng) | `ZONE` (clearing), `VILLAGER` | `VILLAGER.x/y/health`, `ZONE.clear_progress/status/squad`, `VILLAGER.renown`, `HERO` |
| 5. Tiêu thụ | `STOCK`, `VILLAGER` | `STOCK` (ăn uống, `resource_def.perishable_days`) |
| 5b. Ruộng (mỗi ngày) | `FIELD`, `crop_def`, mùa, `WORLD.drought_days` | `FIELD.growth/stage/ripe_amount/fertility` |
| 6. Sự kiện | `event_def`, `WORLD.rng_state`, toàn bộ state | Theo `effects` (kể cả `field_yield`, `drought_days`), `EVENT_LOG`, `WORLD.last_fired` |
| 6b. Đột kích biên giới (mỗi ngày) | `ZONE`, `TILE`, lính ở nhà, `building_def.defense` | `VILLAGER.health/needs`, `STOCK`, `BUILDING.condition`, `EVENT_LOG` |
| 6c. Kỹ thuật (mỗi ngày) | `PROGRESS.counters`, `tech_def` | `PROGRESS.unlocked`, `EVENT_LOG` |
| 4c. Tri thức (mỗi tick) | học giả ở Nhà học, người già không nghề | `PROGRESS.knowledge/research_points/unlocked` |
| 7. Mở khóa giai đoạn | dân số, `BUILDING`, `STOCK` | `WORLD.stage` |

## 6. File save

```json
{
  "save_version": 6,
  "world":   { "seed": 42, "rng_state": 123, "tick": 0, "stage": "survival", "width": 64, "height": 48, "next_id": 1 },
  "tiles":   { "terrain": ["terrain.sand", "..."], "zone": [0, "..."], "building": [null, "..."], "resource": [0, "..."] },
  "zones":     [ { "id": 1, "danger": 2, "monster_def_id": "monster.wolf", "status": "discovered" } ],
  "stock":     { "res.wood": 0, "res.berries": 30, "res.wreck_debris": 12 },
  "buildings": [ { "id": 5, "def_id": "building.tent", "x": 10, "y": 8, "status": "active" } ],
  "villagers": [ { "id": 2, "name": "Aldric", "job_id": "job.gatherer", "origin": "founder",
                   "needs": { "need.food": 70 }, "traits": ["trait.stubborn"], "skills": { "job.gatherer": { "level": 1, "xp": 0 } } } ],
  "tasks":     [ { "villager_id": 2, "kind": "gather", "target_x": 12, "target_y": 9, "progress": 0.4 } ],
  "items":     [ { "id": 40, "def_id": "item.iron_sword", "quality": 1.1, "owner_villager_id": 2, "made_tick": 900 } ],
  "heroes":    [ { "villager_id": 2, "title": "Aldric Wolfbane", "since_tick": 1200 } ],
  "log":       [ { "id": 9, "tick": 0, "text": "Con tàu vỡ tan trên bờ đá.", "importance": 3 } ]
}
```

Ghi chú về file save:
- Dữ liệu ô đất lưu dạng mảng theo cột (mỗi thuộc tính một mảng) để file nhỏ.
- `needs`, `traits`, `skills` được lồng trong từng dân, cả ở runtime lẫn trong file save (quan hệ 1–n thuộc sở hữu, không cần bảng riêng).
- v6: `progress` (kỹ thuật, nghiên cứu, tri thức). Save cũ được biết sẵn Làm ruộng, Mộc, Xây đá.
- v5: ruộng (`BUILDING.field`, nông trại cũ thành ruộng bỏ hoang, luân canh tự động), `world.drought_days`, `world.last_fired`; thêm `res.vegetables`, `res.legumes`.
- v4: `res.food` tách thành `res.berries` + `res.grain`; `world.monotony_days` (số ngày ăn đơn điệu). Hư hỏng thức ăn chạy mỗi ngày trong `src/sim/food.ts`.
- Code tương ứng: `src/sim/types.ts` (kiểu dữ liệu), `src/sim/save.ts` (save/migrate).
