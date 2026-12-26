-- ডেমো কনটেন্ট (সাইট ভরা দেখাতে)। সব ডেমো ড্যাশবোর্ড > সিস্টেম > “ডেমো কনটেন্ট মুছুন” বোতামে একসাথে মোছা যায়।
-- একবারই বসে; মুছে ফেললে আবার আসে না।
do $$
declare au uuid; cid uuid; aid uuid; i int := 0; sl text;
begin
if exists (select 1 from public.app_migrations where name = '20261224000010_demo_content') then return; end if;
select id into au from public.profiles where role in ('super_admin','managing_director') order by (role='super_admin') desc, created_at limit 1;

  select id into cid from public.categories where slug='world';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/world.webp', 'ডেমো ছবি', null, array['__demo__'], true, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-world-1-bn', 'বিভিন্ন দেশের শিক্ষার্থীদের নতুন আন্তর্জাতিক বিনিময় কর্মসূচি', 'বিশ্বের নানা প্রান্তের ঘটনা ও তার পেছনের প্রেক্ষাপট', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বিশ্বের নানা প্রান্তের ঘটনা ও তার পেছনের প্রেক্ষাপট</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-world-1-en', 'International exchange programme opens for students in twelve countries', 'Events from around the world and the context behind them', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Events from around the world and the context behind them</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-world-1-ar', 'برنامج تبادل دولي جديد للطلاب في اثنتي عشرة دولة', 'أحداث من مختلف أنحاء العالم والسياق وراءها', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>أحداث من مختلف أنحاء العالم والسياق وراءها</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-world-1-ur', 'بارہ ممالک کے طلبہ کے لیے نیا بین الاقوامی تبادلہ پروگرام', 'دنیا بھر کے واقعات اور ان کا پس منظر', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>دنیا بھر کے واقعات اور ان کا پس منظر</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='world';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/world.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-world-2-bn', 'জলবায়ু সম্মেলনের আগে নগর-পরিকল্পনাবিদদের নতুন প্রস্তাব', 'বিশ্বের নানা প্রান্তের ঘটনা ও তার পেছনের প্রেক্ষাপট', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বিশ্বের নানা প্রান্তের ঘটনা ও তার পেছনের প্রেক্ষাপট</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-world-2-en', 'Urban planners publish a new proposal ahead of the climate summit', 'Events from around the world and the context behind them', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Events from around the world and the context behind them</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='bangladesh';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/bangladesh.webp', 'ডেমো ছবি', null, array['__demo__'], true, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-bangladesh-1-bn', 'গ্রামীণ গ্রন্থাগারে ডিজিটাল পাঠের নতুন উদ্যোগ', 'দেশের জনজীবন, অর্থনীতি ও সমাজের বিভিন্ন দিক', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>দেশের জনজীবন, অর্থনীতি ও সমাজের বিভিন্ন দিক</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-bangladesh-1-en', 'A new digital reading drive reaches village libraries', 'Everyday life, economy and society across the country', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Everyday life, economy and society across the country</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-bangladesh-1-ar', 'مبادرة جديدة للقراءة الرقمية في مكتبات القرى', 'جوانب من الحياة اليومية والاقتصاد والمجتمع', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>جوانب من الحياة اليومية والاقتصاد والمجتمع</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-bangladesh-1-ur', 'گاؤں کی لائبریریوں میں ڈیجیٹل مطالعے کی نئی مہم', 'ملک میں روزمرہ زندگی، معیشت اور معاشرہ', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>ملک میں روزمرہ زندگی، معیشت اور معاشرہ</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='bangladesh';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/bangladesh.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-bangladesh-2-bn', 'নদীভিত্তিক পর্যটনে স্থানীয় তরুণদের উদ্যোগ', 'দেশের জনজীবন, অর্থনীতি ও সমাজের বিভিন্ন দিক', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>দেশের জনজীবন, অর্থনীতি ও সমাজের বিভিন্ন দিক</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-bangladesh-2-en', 'Local youth build river-based tourism projects', 'Everyday life, economy and society across the country', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Everyday life, economy and society across the country</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='politics';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/politics.webp', 'ডেমো ছবি', null, array['__demo__'], true, true, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-politics-1-bn', 'নীতি-আলোচনায় নাগরিক অংশগ্রহণ বাড়াতে নতুন প্ল্যাটফর্ম', 'নীতি, প্রতিষ্ঠান ও নাগরিক দায়িত্ব নিয়ে আলোচনা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>নীতি, প্রতিষ্ঠান ও নাগরিক দায়িত্ব নিয়ে আলোচনা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-politics-1-en', 'A new platform aims to widen citizen input in policy debates', 'Discussion of policy, institutions and civic responsibility', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Discussion of policy, institutions and civic responsibility</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-politics-1-ar', 'منصة جديدة لتوسيع مشاركة المواطنين في النقاشات السياسية', 'نقاش حول السياسات والمؤسسات والمسؤولية المدنية', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>نقاش حول السياسات والمؤسسات والمسؤولية المدنية</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-politics-1-ur', 'پالیسی مباحثے میں شہریوں کی شرکت بڑھانے کے لیے نیا پلیٹ فارم', 'پالیسی، اداروں اور شہری ذمہ داری پر گفتگو', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>پالیسی، اداروں اور شہری ذمہ داری پر گفتگو</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='politics';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/politics.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-politics-2-bn', 'স্থানীয় সরকারের বাজেট বোঝার সহজ গাইড', 'নীতি, প্রতিষ্ঠান ও নাগরিক দায়িত্ব নিয়ে আলোচনা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>নীতি, প্রতিষ্ঠান ও নাগরিক দায়িত্ব নিয়ে আলোচনা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-politics-2-en', 'A plain guide to understanding local government budgets', 'Discussion of policy, institutions and civic responsibility', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Discussion of policy, institutions and civic responsibility</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='business';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/business.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-business-1-bn', 'ছোট উদ্যোক্তাদের জন্য অনলাইন বিক্রির প্রশিক্ষণ শুরু', 'বাজার, উদ্যোগ ও অর্থনীতির সহজ ব্যাখ্যা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বাজার, উদ্যোগ ও অর্থনীতির সহজ ব্যাখ্যা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-business-1-en', 'Online selling workshops start for small entrepreneurs', 'Plain explanations of markets, enterprise and the economy', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Plain explanations of markets, enterprise and the economy</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-business-1-ar', 'ورش تدريب على البيع عبر الإنترنت لأصحاب المشاريع الصغيرة', 'شروحات مبسطة للأسواق والمشاريع والاقتصاد', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>شروحات مبسطة للأسواق والمشاريع والاقتصاد</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-business-1-ur', 'چھوٹے کاروباریوں کے لیے آن لائن فروخت کی تربیت شروع', 'منڈی، کاروبار اور معیشت کی آسان وضاحت', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>منڈی، کاروبار اور معیشت کی آسان وضاحت</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='business';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/business.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-business-2-bn', 'টেকসই প্যাকেজিংয়ে বিনিয়োগ বাড়ছে', 'বাজার, উদ্যোগ ও অর্থনীতির সহজ ব্যাখ্যা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বাজার, উদ্যোগ ও অর্থনীতির সহজ ব্যাখ্যা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-business-2-en', 'Investment in sustainable packaging keeps growing', 'Plain explanations of markets, enterprise and the economy', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Plain explanations of markets, enterprise and the economy</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='technology';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/technology.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-technology-1-bn', 'স্কুলে কোডিং শেখানোর নতুন বিনামূল্যের পাঠক্রম', 'প্রযুক্তি কীভাবে দৈনন্দিন জীবন বদলাচ্ছে', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>প্রযুক্তি কীভাবে দৈনন্দিন জীবন বদলাচ্ছে</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-technology-1-en', 'A free coding curriculum arrives for secondary schools', 'How technology is changing everyday life', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>How technology is changing everyday life</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-technology-1-ar', 'منهج مجاني جديد لتعليم البرمجة في المدارس', 'كيف تغيّر التكنولوجيا حياتنا اليومية', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>كيف تغيّر التكنولوجيا حياتنا اليومية</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-technology-1-ur', 'اسکولوں میں کوڈنگ سکھانے کا نیا مفت نصاب', 'ٹیکنالوجی روزمرہ زندگی کو کیسے بدل رہی ہے', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>ٹیکنالوجی روزمرہ زندگی کو کیسے بدل رہی ہے</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='technology';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/technology.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-technology-2-bn', 'স্মার্টফোনের ব্যাটারি দীর্ঘস্থায়ী করার সহজ কিছু উপায়', 'প্রযুক্তি কীভাবে দৈনন্দিন জীবন বদলাচ্ছে', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>প্রযুক্তি কীভাবে দৈনন্দিন জীবন বদলাচ্ছে</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-technology-2-en', 'Simple ways to make your smartphone battery last longer', 'How technology is changing everyday life', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>How technology is changing everyday life</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='science';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/science.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-science-1-bn', 'রাতের আকাশ দেখার জন্য নাগরিক বিজ্ঞান উৎসব', 'বিজ্ঞানের নতুন আবিষ্কার ও তার মানে', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বিজ্ঞানের নতুন আবিষ্কার ও তার মানে</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-science-1-en', 'A citizen-science festival invites everyone to watch the night sky', 'New discoveries in science and what they mean', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>New discoveries in science and what they mean</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-science-1-ar', 'مهرجان علمي للمواطنين لمراقبة سماء الليل', 'اكتشافات علمية جديدة ومعناها', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>اكتشافات علمية جديدة ومعناها</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-science-1-ur', 'رات کے آسمان کے مشاہدے کے لیے شہری سائنس میلہ', 'سائنس کی نئی دریافتیں اور ان کے معنی', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>سائنس کی نئی دریافتیں اور ان کے معنی</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='science';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/science.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-science-2-bn', 'মাটির স্বাস্থ্য পরীক্ষায় নতুন সহজ পদ্ধতি', 'বিজ্ঞানের নতুন আবিষ্কার ও তার মানে', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বিজ্ঞানের নতুন আবিষ্কার ও তার মানে</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-science-2-en', 'A simpler method for testing soil health', 'New discoveries in science and what they mean', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>New discoveries in science and what they mean</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='education';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/education.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-education-1-bn', 'শিক্ষকদের জন্য মিশ্র-পদ্ধতির নতুন প্রশিক্ষণ', 'শিক্ষা, শেখা ও শিক্ষাপ্রতিষ্ঠানের খবর', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>শিক্ষা, শেখা ও শিক্ষাপ্রতিষ্ঠানের খবর</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-education-1-en', 'New blended-learning training for teachers', 'News about education, learning and schools', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>News about education, learning and schools</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-education-1-ar', 'تدريب جديد للمعلمين على التعلم المدمج', 'أخبار التعليم والتعلّم والمدارس', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>أخبار التعليم والتعلّم والمدارس</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-education-1-ur', 'اساتذہ کے لیے مخلوط تدریس کی نئی تربیت', 'تعلیم، سیکھنے اور اداروں کی خبریں', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>تعلیم، سیکھنے اور اداروں کی خبریں</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='education';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/education.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-education-2-bn', 'পরীক্ষার আগে মানসিক চাপ কমানোর পাঁচটি অভ্যাস', 'শিক্ষা, শেখা ও শিক্ষাপ্রতিষ্ঠানের খবর', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>শিক্ষা, শেখা ও শিক্ষাপ্রতিষ্ঠানের খবর</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-education-2-en', 'Five habits that ease exam stress', 'News about education, learning and schools', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>News about education, learning and schools</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='sports';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/sports.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-sports-1-bn', 'আন্তঃস্কুল ফুটবল টুর্নামেন্টের উদ্বোধনী দিনে উৎসব', 'খেলার মাঠের খবর, বিশ্লেষণ ও মানুষের গল্প', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>খেলার মাঠের খবর, বিশ্লেষণ ও মানুষের গল্প</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-sports-1-en', 'Opening day brings festival mood to the inter-school football tournament', 'Match reports, analysis and the people behind sport', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Match reports, analysis and the people behind sport</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-sports-1-ar', 'افتتاح بطولة كرة القدم بين المدارس بأجواء احتفالية', 'تقارير المباريات وتحليلات وقصص الناس', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>تقارير المباريات وتحليلات وقصص الناس</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-sports-1-ur', 'بین الاسکول فٹبال ٹورنامنٹ کا جشن کے ماحول میں آغاز', 'میچ رپورٹس، تجزیے اور کھلاڑیوں کی کہانیاں', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>میچ رپورٹس، تجزیے اور کھلاڑیوں کی کہانیاں</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='sports';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/sports.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-sports-2-bn', 'নতুন প্রজন্মের সাঁতারুদের জন্য উন্মুক্ত অনুশীলন', 'খেলার মাঠের খবর, বিশ্লেষণ ও মানুষের গল্প', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>খেলার মাঠের খবর, বিশ্লেষণ ও মানুষের গল্প</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-sports-2-en', 'Open practice sessions welcome a new generation of swimmers', 'Match reports, analysis and the people behind sport', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Match reports, analysis and the people behind sport</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='opinion';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/opinion.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-opinion-1-bn', 'পড়ার অভ্যাস ফিরিয়ে আনতে আমরা কী করতে পারি', 'লেখকের নিজস্ব মত ও যুক্তি', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>লেখকের নিজস্ব মত ও যুক্তি</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-opinion-1-en', 'What can we do to bring back the habit of reading', 'The author''s own views and reasoning', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>The author''s own views and reasoning</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-opinion-1-ar', 'ماذا نفعل لإعادة عادة القراءة', 'آراء الكاتب وحججه', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>آراء الكاتب وحججه</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-opinion-1-ur', 'مطالعے کی عادت واپس لانے کے لیے ہم کیا کر سکتے ہیں', 'مصنف کی اپنی رائے اور دلائل', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>مصنف کی اپنی رائے اور دلائل</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='opinion';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/opinion.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-opinion-2-bn', 'শহরের শব্দদূষণ নিয়ে আমাদের নীরবতা কেন', 'লেখকের নিজস্ব মত ও যুক্তি', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>লেখকের নিজস্ব মত ও যুক্তি</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-opinion-2-en', 'Why are we so quiet about noise in our cities', 'The author''s own views and reasoning', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>The author''s own views and reasoning</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='videos';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'video_story', 'published', cid, au, '/demo/videos.webp', 'ডেমো ছবি', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-videos-1-bn', 'এক মিনিটে জানুন: বৃষ্টির পানি সংরক্ষণের সহজ উপায়', 'ভিডিও প্রতিবেদন ও ব্যাখ্যা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>ভিডিও প্রতিবেদন ও ব্যাখ্যা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-videos-1-en', 'In one minute: easy ways to store rainwater', 'Video reports and explainers', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Video reports and explainers</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-videos-1-ar', 'في دقيقة: طرق سهلة لتخزين مياه الأمطار', 'تقارير وشروحات مصوّرة', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>تقارير وشروحات مصوّرة</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-videos-1-ur', 'ایک منٹ میں: بارش کا پانی محفوظ کرنے کے آسان طریقے', 'ویڈیو رپورٹس اور وضاحتیں', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>ویڈیو رپورٹس اور وضاحتیں</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='videos';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/videos.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-videos-2-bn', 'ভিডিও: পুরোনো বইয়ের দোকানে একটি বিকেল', 'ভিডিও প্রতিবেদন ও ব্যাখ্যা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>ভিডিও প্রতিবেদন ও ব্যাখ্যা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-videos-2-en', 'Video: an afternoon in an old bookshop', 'Video reports and explainers', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Video reports and explainers</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;

  -- ডেমো সাবস্ক্রাইবার, বার্তা, ক্যাম্পেইন, মিডিয়া
  insert into public.newsletter_subscribers (email, lang, status, source, verified_at)
  select 'demo' || g || '@example.com', (array['bn','bn','en','ar','ur','bn'])[g], 'active', 'demo', now() - (g || ' days')::interval from generate_series(1,6) g
  on conflict do nothing;
  insert into public.contact_messages (name, email, subject, message)
  values ('ডেমো পাঠক', 'demo.reader@example.com', '[ডেমো] সাইট নিয়ে মতামত', 'সাইটটি খুব সুন্দর হয়েছে। (ডেমো বার্তা)'),
         ('Demo Visitor', 'demo.visitor@example.com', '[ডেমো] Partnership question', 'Hello, how can we contribute stories? (demo message)'),
         ('ডেমো লেখক', 'demo.writer@example.com', '[ডেমো] লেখা পাঠানোর নিয়ম', 'আমি কীভাবে লেখা পাঠাতে পারি? (ডেমো বার্তা)');
  insert into public.newsletter_campaigns (name, lang, subject, preheader, body_html, status, sent_at)
  values ('[ডেমো] সাপ্তাহিক সংকলন', 'bn', 'এই সপ্তাহের সেরা লেখা', 'চিন্তাঙ্গনের নির্বাচিত লেখা', '<p>এই সপ্তাহের নির্বাচিত লেখা (ডেমো)।</p>', 'draft', null);

  insert into public.media (path, url, mime_type, size_bytes, alt_text, uploaded_by) values
    ('demo/world.webp', '/demo/world.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/bangladesh.webp', '/demo/bangladesh.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/politics.webp', '/demo/politics.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/business.webp', '/demo/business.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/technology.webp', '/demo/technology.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/science.webp', '/demo/science.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/education.webp', '/demo/education.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/sports.webp', '/demo/sports.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/opinion.webp', '/demo/opinion.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/videos.webp', '/demo/videos.webp', 'image/webp', 5000, 'ডেমো ছবি', au)
  on conflict (path) do nothing;
  insert into public.app_migrations (name) values ('20261224000010_demo_content') on conflict do nothing;
end $$;


-- ডেমো মোছার ফাংশন (শুধু সেটিংস-ব্যবস্থাপনার অনুমতি যাঁর আছে)
create or replace function public.remove_demo_content()
returns jsonb language plpgsql security definer set search_path = public as $$
declare a int; s int; m int; c int; md int;
begin
  if not public.has_perm('manage_settings') then raise exception 'not allowed'; end if;
  delete from public.articles where '__demo__' = any(tags); get diagnostics a = row_count;
  delete from public.newsletter_subscribers where source = 'demo'; get diagnostics s = row_count;
  delete from public.contact_messages where subject like '[ডেমো]%'; get diagnostics m = row_count;
  delete from public.newsletter_campaigns where name like '[ডেমো]%'; get diagnostics c = row_count;
  delete from public.media where path like 'demo/%'; get diagnostics md = row_count;
  return jsonb_build_object('articles', a, 'subscribers', s, 'messages', m, 'campaigns', c, 'media', md);
end $$;
revoke all on function public.remove_demo_content() from public, anon;
grant execute on function public.remove_demo_content() to authenticated;

create or replace function public.demo_content_count()
returns int language sql stable security definer set search_path = public as $$
  select case when public.has_perm('manage_settings') then (select count(*)::int from public.articles where '__demo__' = any(tags)) else 0 end
$$;
revoke all on function public.demo_content_count() from public, anon;
grant execute on function public.demo_content_count() to authenticated;
