-- Test data for the community board. Run AFTER the community_posts section of schema.sql.
-- Posts are attributed to the first existing profile (requires at least one signed-in user).
insert into community_posts (user_id, kind, work_title, title, body, url)
select p.id, v.kind, v.work_title, v.title, v.body, v.url
from (select id from profiles order by created_at limit 1) p
cross join (values
  ('review',  '기생충',          '두 번 봐도 새로운 영화', '계단과 냄새를 이용한 연출이 다시 볼 때마다 다르게 읽힙니다. 후반부 반전이 특히 인상적이었어요.', ''),
  ('review',  '오징어 게임',      '게임 설계가 돋보인 시즌 1', '단순한 어린이 놀이를 극한 상황에 옮겨 놓은 설정이 몰입감을 줍니다. 다만 중반부 전개는 조금 느슨했어요.', ''),
  ('request', '비포 선라이즈',    '비포 시리즈 정보 요청', '비포 선라이즈, 선셋, 미드나잇 세 편을 순서대로 볼 수 있는 곳이 있으면 알려주세요.', ''),
  ('link',    '월드 오브 모션',   '무료 시청 가능한 곳 공유', '광고 포함 무료로 볼 수 있는 곳입니다. 지역에 따라 재생이 안 될 수 있으니 확인해 주세요.', 'https://www.themoviedb.org/'),
  ('request', '',                '최신 한국 드라마 추가 요청', '이번 달에 방영을 시작한 한국 드라마도 목록에 더 빨리 반영되면 좋겠습니다.', '')
) as v(kind, work_title, title, body, url);
