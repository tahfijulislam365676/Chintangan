-- =====================================================================
-- চিন্তাঙ্গন / Chintangan — ধাপ ৩: শুরুর ডেটা (ক্যাটাগরি, পেজ, সেটিংস)
-- "on conflict do nothing" — ড্যাশবোর্ডে আপনার করা পরিবর্তন কখনো মুছবে না।
-- সব কিছুই পরে ড্যাশবোর্ড থেকে বদলানো যাবে।
-- =====================================================================

-- ক্যাটাগরি --------------------------------------------------------------
insert into public.categories (slug, sort_order) values
  ('world',1),('bangladesh',2),('politics',3),('business',4),('technology',5),
  ('science',6),('education',7),('sports',8),('opinion',9),('videos',10)
on conflict (slug) do nothing;

create or replace function pg_temp.cat(p_slug text, p_lang text, p_name text, p_desc text) returns void
language sql as $$
  insert into public.category_translations (category_id, lang, name, description)
  select id, p_lang, p_name, p_desc from public.categories where slug = p_slug
  on conflict (category_id, lang) do nothing
$$;

select pg_temp.cat('world','bn','বিশ্ব','বিশ্বজুড়ে গুরুত্বপূর্ণ ঘটনা ও বিশ্লেষণ।');
select pg_temp.cat('world','en','World','Important events and analysis from around the world.');
select pg_temp.cat('world','ar','العالم','أحداث وتحليلات مهمة من حول العالم.');
select pg_temp.cat('world','ur','دنیا','دنیا بھر کے اہم واقعات اور تجزیے۔');
select pg_temp.cat('bangladesh','bn','বাংলাদেশ','বাংলাদেশের সংবাদ, সমাজ ও অর্থনীতি।');
select pg_temp.cat('bangladesh','en','Bangladesh','News, society and economy from Bangladesh.');
select pg_temp.cat('bangladesh','ar','بنغلاديش','أخبار بنغلاديش ومجتمعها واقتصادها.');
select pg_temp.cat('bangladesh','ur','بنگلہ دیش','بنگلہ دیش کی خبریں، معاشرہ اور معیشت۔');
select pg_temp.cat('politics','bn','রাজনীতি','রাজনীতি ও নীতি-সংক্রান্ত প্রতিবেদন।');
select pg_temp.cat('politics','en','Politics','Reporting on politics and policy.');
select pg_temp.cat('politics','ar','سياسة','تقارير عن السياسة والسياسات العامة.');
select pg_temp.cat('politics','ur','سیاست','سیاست اور پالیسی سے متعلق رپورٹیں۔');
select pg_temp.cat('business','bn','ব্যবসা','ব্যবসা, বাজার ও অর্থনীতির খবর।');
select pg_temp.cat('business','en','Business','Business, markets and the economy.');
select pg_temp.cat('business','ar','أعمال','أخبار الأعمال والأسواق والاقتصاد.');
select pg_temp.cat('business','ur','کاروبار','کاروبار، منڈیوں اور معیشت کی خبریں۔');
select pg_temp.cat('technology','bn','প্রযুক্তি','প্রযুক্তি ও উদ্ভাবনের খবর ও ব্যাখ্যা।');
select pg_temp.cat('technology','en','Technology','Technology and innovation news and explainers.');
select pg_temp.cat('technology','ar','تكنولوجيا','أخبار وشروحات التكنولوجيا والابتكار.');
select pg_temp.cat('technology','ur','ٹیکنالوجی','ٹیکنالوجی اور جدت کی خبریں اور وضاحتیں۔');
select pg_temp.cat('science','bn','বিজ্ঞান','বিজ্ঞান ও গবেষণার প্রতিবেদন।');
select pg_temp.cat('science','en','Science','Science and research reporting.');
select pg_temp.cat('science','ar','علوم','تقارير العلوم والبحوث.');
select pg_temp.cat('science','ur','سائنس','سائنس اور تحقیق کی رپورٹیں۔');
select pg_temp.cat('education','bn','শিক্ষা','শিক্ষা ও শিক্ষাব্যবস্থার খবর।');
select pg_temp.cat('education','en','Education','Education news and perspectives.');
select pg_temp.cat('education','ar','تعليم','أخبار التعليم ووجهات النظر.');
select pg_temp.cat('education','ur','تعلیم','تعلیم کی خبریں اور نقطۂ نظر۔');
select pg_temp.cat('sports','bn','খেলাধুলা','খেলাধুলার সর্বশেষ খবর।');
select pg_temp.cat('sports','en','Sports','Latest sports coverage.');
select pg_temp.cat('sports','ar','رياضة','أحدث التغطيات الرياضية.');
select pg_temp.cat('sports','ur','کھیل','کھیلوں کی تازہ ترین خبریں۔');
select pg_temp.cat('opinion','bn','মতামত','বিশ্লেষণ ও মতামতধর্মী লেখা।');
select pg_temp.cat('opinion','en','Opinion','Analysis and opinion pieces.');
select pg_temp.cat('opinion','ar','رأي','مقالات التحليل والرأي.');
select pg_temp.cat('opinion','ur','رائے','تجزیہ اور رائے پر مبنی تحریریں۔');
select pg_temp.cat('videos','bn','ভিডিও','ভিডিও প্রতিবেদন ও মাল্টিমিডিয়া।');
select pg_temp.cat('videos','en','Videos','Video reports and multimedia.');
select pg_temp.cat('videos','ar','فيديو','تقارير مصورة ووسائط متعددة.');
select pg_temp.cat('videos','ur','ویڈیوز','ویڈیو رپورٹیں اور ملٹی میڈیا۔');

-- সাইট সেটিংস ------------------------------------------------------------
insert into public.site_settings (key, value, is_public) values
  ('site_name', '{"bn":"চিন্তাঙ্গন","en":"Chintangan","ar":"Chintangan","ur":"Chintangan"}', true),
  ('tagline', '{"bn":"শিরোনামের বাইরে। উপলব্ধির পথে।","en":"Beyond Headlines. Towards Understanding.","ar":"ما وراء العناوين.. نحو الفهم","ur":"سرخیوں سے آگے۔ فہم کی جانب۔"}', true),
  ('about_short', '{"bn":"চিন্তাঙ্গন একটি স্বাধীন ডিজিটাল মিডিয়া প্ল্যাটফর্ম। বিশ্বজুড়ে গুরুত্বপূর্ণ ঘটনা, সংবাদ ও বিশ্লেষণ পাঠকের কাছে নির্ভরযোগ্যভাবে তুলে ধরাই আমাদের লক্ষ্য।","en":"Chintangan is an independent digital media platform. Our mission is to bring important events, news, and perspectives to readers around the world.","ar":"تشينتانغان منصة إعلامية رقمية مستقلة. مهمتنا إيصال الأحداث والأخبار ووجهات النظر المهمة إلى القراء حول العالم.","ur":"چنتنگن ایک آزاد ڈیجیٹل میڈیا پلیٹ فارم ہے۔ ہمارا مقصد دنیا بھر کے قارئین تک اہم واقعات، خبریں اور نقطۂ نظر پہنچانا ہے۔"}', true),
  ('social', '{"facebook":"https://www.facebook.com/chintangan.page/","youtube":"https://www.youtube.com/@chintaangan","instagram":"https://www.instagram.com/official.chintangan/","x":"https://x.com/chintaangan"}', true),
  ('contact', '{"email":"officialchintangan@gmail.com","address":"ONLINE","founder":"MD. TAHFIJUL ISLAM"}', true),
  ('features', '{"newsletter":true,"comments":false,"reader_accounts":false,"ads":false}', true),
  ('editorial', '{"auto_publish_for_editors":true,"reading_speed_wpm":200}', false)
on conflict (key) do nothing;

-- পেজ (ড্যাশবোর্ডের "পেজ" থেকে সম্পাদনা করুন) ------------------------------
insert into public.pages (slug, kind, sort_order) values
  ('about','company',1),('contact','company',2),('advertising','company',3),('team','company',4),
  ('editorial-policy','policy',1),('corrections-policy','policy',2),('privacy-policy','policy',3),
  ('terms','policy',4),('cookie-policy','policy',5),('advertisement-policy','policy',6),('copyright-policy','policy',7)
on conflict (slug) do nothing;

create or replace function pg_temp.pg(p_slug text, p_lang text, p_title text, p_desc text, p_body text) returns void
language sql as $$
  insert into public.page_translations (page_id, lang, title, description, body)
  select id, p_lang, p_title, p_desc, p_body from public.pages where slug = p_slug
  on conflict (page_id, lang) do nothing
$$;

-- শিরোনাম ও বর্ণনা: ৪ ভাষা (অনুচ্ছেদ: বাংলা ও ইংরেজি; আরবি/উর্দু অনুচ্ছেদ পরে ড্যাশবোর্ড থেকে যোগ হবে)
select pg_temp.pg('about','ar','من نحن','تعرّف على تشينتانغان.','');
select pg_temp.pg('about','ur','ہمارے بارے میں','چنتنگن کے بارے میں جانیں۔','');
select pg_temp.pg('contact','ar','اتصل بنا','طرق التواصل معنا.','');
select pg_temp.pg('contact','ur','رابطہ کریں','ہم سے رابطے کے طریقے۔','');
select pg_temp.pg('advertising','ar','الإعلان','الإعلان مع تشينتانغان.','');
select pg_temp.pg('advertising','ur','اشتہارات','چنتنگن کے ساتھ اشتہار۔','');
select pg_temp.pg('team','ar','فريقنا','الفريق التحريري.','');
select pg_temp.pg('team','ur','ہماری ٹیم','ادارتی ٹیم۔','');
select pg_temp.pg('editorial-policy','ar','السياسة التحريرية','كيف نُعدّ الأخبار ونتحقق منها.','');
select pg_temp.pg('editorial-policy','ur','ادارتی پالیسی','ہم خبر کیسے تیار اور تصدیق کرتے ہیں۔','');
select pg_temp.pg('corrections-policy','ar','سياسة التصحيحات','كيف نتعامل مع الأخطاء.','');
select pg_temp.pg('corrections-policy','ur','اصلاح کی پالیسی','غلطیوں کی درستی کا طریقہ۔','');
select pg_temp.pg('privacy-policy','ar','سياسة الخصوصية','كيف نحمي معلوماتك.','');
select pg_temp.pg('privacy-policy','ur','رازداری کی پالیسی','ہم آپ کی معلومات کا تحفظ کیسے کرتے ہیں۔','');
select pg_temp.pg('terms','ar','الشروط والأحكام','شروط استخدام الموقع.','');
select pg_temp.pg('terms','ur','شرائط و ضوابط','سائٹ کے استعمال کی شرائط۔','');
select pg_temp.pg('cookie-policy','ar','سياسة ملفات تعريف الارتباط','كيف نستخدم ملفات تعريف الارتباط.','');
select pg_temp.pg('cookie-policy','ur','کوکی پالیسی','ہم کوکیز کیسے استعمال کرتے ہیں۔','');
select pg_temp.pg('advertisement-policy','ar','سياسة الإعلانات','قواعد الإعلانات والمحتوى الممول.','');
select pg_temp.pg('advertisement-policy','ur','اشتہاری پالیسی','اشتہارات اور اسپانسرڈ مواد کے اصول۔','');
select pg_temp.pg('copyright-policy','ar','حقوق النشر والترخيص','حقوق النشر وترخيص المحتوى.','');
select pg_temp.pg('copyright-policy','ur','کاپی رائٹ اور لائسنسنگ','کاپی رائٹ اور مواد کی لائسنسنگ۔','');

-- ইংরেজি ------------------------------------------------------------------
select pg_temp.pg('about','en','About Us','Learn about Chintangan.',
$b$<p>Chintangan is an independent, bilingual digital publishing and media platform founded by MD. TAHFIJUL ISLAM. We publish in Bengali and English, with more languages added over time.</p>
<h2>Our mission</h2><p>Beyond Headlines. Towards Understanding. We aim to bring important events, explainers, interviews, opinion and multimedia stories to readers in Bangladesh and around the world, clearly labelled and responsibly sourced.</p>
<h2>What we publish</h2><ul><li>News and special reports</li><li>Explainers and research-based articles</li><li>Interviews and features</li><li>Opinion and analysis, always labelled as such</li><li>Photo and video stories</li></ul>
<h2>Our promise</h2><p>We separate news from opinion and sponsored content, credit our sources, and correct mistakes openly. Read our Editorial Policy and Corrections Policy for details.</p>$b$);

select pg_temp.pg('contact','en','Contact Us','How to get in touch with us.',
$b$<p>We welcome tips, feedback, correction requests and partnership enquiries.</p>
<ul><li>Email: <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a></li><li>Address: Online (Chintangan operates as a digital-only publication)</li></ul>
<h2>Report an error</h2><p>If you believe a story contains a factual error, write to us with the link and the correction you suggest. See our Corrections Policy.</p>
<h2>Complaints</h2><p>If you have a complaint about our content, email us with the subject "Complaint". We aim to acknowledge complaints within 3 working days.</p>$b$);

select pg_temp.pg('advertising','en','Advertising','Advertising with Chintangan.',
$b$<p>Chintangan offers direct advertising and clearly labelled sponsored content. All paid content is marked, and advertising never influences our editorial decisions.</p>
<h2>Opportunities</h2><ul><li>Display advertising on selected pages</li><li>Sponsored articles, labelled "Sponsored"</li><li>Newsletter and video sponsorship (when available)</li></ul>
<p>To enquire, email <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a>. Please also read our Advertisement Policy.</p>$b$);

select pg_temp.pg('team','en','Our Team','The Chintangan editorial team.',
$b$<p>Chintangan is led by its founder, MD. TAHFIJUL ISLAM. As our editorial team grows, profiles of our editors, reporters and contributors will be published here.</p>$b$);

select pg_temp.pg('editorial-policy','en','Editorial Policy','How we report and verify.',
$b$<h2>Accuracy and verification</h2><p>We aim to publish only information we have reason to believe is true. We verify claims with reliable primary sources where possible, and we do not present unverified claims as established fact.</p>
<h2>Sources</h2><p>We credit sources and link to them where we can. When a source must remain anonymous for safety reasons, an editor must know the identity and approve the use.</p>
<h2>Independence</h2><p>Our editorial decisions are independent of advertisers, sponsors and political or commercial interests.</p>
<h2>News, opinion and sponsored content</h2><p>News reports, analysis, opinion and sponsored content are clearly labelled and kept distinct.</p>
<h2>Originality</h2><p>We do not copy other publishers' articles, photographs or videos. Images and media are used only with proper rights or licence, and credited.</p>
<h2>Fairness and dignity</h2><p>We seek comment from people criticised in our reporting, and we take particular care with children, victims of crime and vulnerable people. We do not publish content that incites hatred or violence.</p>
<h2>Review</h2><p>Stories pass from author to editor before publication. We keep an audit trail of changes.</p>$b$);

select pg_temp.pg('corrections-policy','en','Corrections Policy','How we handle corrections.',
$b$<p>We correct errors promptly and openly.</p><ul><li>Significant factual errors are corrected in the story with a visible correction note stating what changed and when.</li><li>Minor typographical fixes may be made without a note.</li><li>We keep a record of the earlier version, the editor, the time and the reason for each correction.</li><li>If a story is found to be seriously flawed, it may be withdrawn with an explanation.</li></ul>
<p>To request a correction, email <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> with the link and the details.</p>$b$);

select pg_temp.pg('privacy-policy','en','Privacy Policy','How we protect your information.',
$b$<p><em>Last updated: 18 December 2026.</em></p>
<h2>Who we are</h2><p>Chintangan (chintangan.com) is operated by its founder, MD. TAHFIJUL ISLAM. Contact: officialchintangan@gmail.com.</p>
<h2>What we collect</h2><ul><li><strong>Newsletter:</strong> your email address and language preference, only if you subscribe.</li><li><strong>Contact forms:</strong> the name, email and message you send.</li><li><strong>Staff accounts:</strong> name, email and role, for team members.</li><li><strong>Technical data:</strong> basic, aggregated usage information needed to run and secure the site.</li></ul>
<h2>How we use it</h2><p>To send the newsletters you requested, to reply to your messages, to operate and secure the site, and to understand which content is useful. We do not sell personal data.</p>
<h2>Your choices and rights</h2><p>You can unsubscribe at any time, and you may ask us to access, correct or delete your personal data by emailing us. We handle such requests in line with the data-protection and cyber-related laws in force in Bangladesh and, for readers in other regions, the laws that apply to them (for example the GDPR for readers in the European Union).</p>
<h2>Storage and security</h2><p>Data is stored with our infrastructure providers using access controls and encryption in transit. No system is perfectly secure, and we work to limit the data we hold.</p>
<h2>Children</h2><p>Our services are not directed at children under 13, and we do not knowingly collect their data.</p>
<h2>Changes</h2><p>We will update this page when our practices change.</p>$b$);

select pg_temp.pg('terms','en','Terms & Conditions','Terms of using this site.',
$b$<p><em>Last updated: 18 December 2026.</em></p>
<h2>Use of the site</h2><p>By using chintangan.com you agree to use it lawfully and not to attempt to disrupt, scrape at harmful volume, or gain unauthorised access to the site or its data.</p>
<h2>Our content</h2><p>Unless stated otherwise, text, graphics and media on Chintangan are owned by or licensed to us. You may quote short extracts with attribution and a link back; other reuse needs our written permission. See our Copyright Policy.</p>
<h2>Accuracy</h2><p>We work to be accurate but provide content "as is". Opinion pieces express the authors' views, not necessarily ours.</p>
<h2>External links</h2><p>We are not responsible for the content of other websites we link to.</p>
<h2>Limitation of liability</h2><p>To the extent permitted by law, we are not liable for losses arising from use of the site.</p>
<h2>Governing law</h2><p>These terms are governed by the laws of the People's Republic of Bangladesh.</p>
<h2>Changes</h2><p>We may update these terms; continued use means you accept the updated terms.</p>$b$);

select pg_temp.pg('cookie-policy','en','Cookie Policy','How we use cookies.',
$b$<p>Cookies are small files stored in your browser.</p>
<ul><li><strong>Essential:</strong> remember your language (NEXT_LOCALE), your light/dark theme, and keep staff signed in.</li><li><strong>Analytics and advertising:</strong> not used at this time. If we introduce them, we will ask for your consent where required and update this page.</li></ul>
<p>You can clear or block cookies in your browser settings; some features such as remembering your language may then not work.</p>$b$);

select pg_temp.pg('advertisement-policy','en','Advertisement Policy','Rules for advertising and sponsored content.',
$b$<ul><li>All advertisements and sponsored content are clearly labelled and distinguishable from editorial content.</li><li>Advertisers have no influence over our reporting, headlines or coverage.</li><li>We do not accept advertising that is unlawful, misleading, hateful, sexually explicit, or that promotes gambling, tobacco, illegal drugs or weapons.</li><li>We may refuse or remove any advertisement at our discretion.</li><li>Where third-party ad networks are used, we will disclose this in our Privacy and Cookie policies and request consent where required.</li></ul>$b$);

select pg_temp.pg('copyright-policy','en','Copyright & Licensing','Copyright and content licensing.',
$b$<h2>Our content</h2><p>© Chintangan. All rights reserved. You may share links to our stories freely. Short quotations with credit and a link are welcome.</p>
<h2>Third-party material</h2><p>We publish photographs, videos and text only when we own them, hold a licence, or have permission. Credits and licence details are shown where applicable.</p>
<h2>Report an infringement</h2><p>If you believe your copyrighted work appears on Chintangan without permission, email <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> with the link, proof of ownership and your contact details. We will review it promptly and remove infringing material. We respect the copyright law in force in Bangladesh, including the Copyright Act 2023.</p>$b$);

-- বাংলা -------------------------------------------------------------------
select pg_temp.pg('about','bn','আমাদের সম্পর্কে','চিন্তাঙ্গন সম্পর্কে জানুন।',
$b$<p>চিন্তাঙ্গন একটি স্বাধীন, দ্বিভাষিক ডিজিটাল প্রকাশনা ও মিডিয়া প্ল্যাটফর্ম, যার প্রতিষ্ঠাতা মোঃ তাহফিজুল ইসলাম। আমরা বাংলা ও ইংরেজিতে প্রকাশ করি, সময়ের সঙ্গে আরও ভাষা যুক্ত হবে।</p>
<h2>আমাদের লক্ষ্য</h2><p>শিরোনামের বাইরে। উপলব্ধির পথে। বাংলাদেশ ও বিশ্বজুড়ে পাঠকের কাছে গুরুত্বপূর্ণ ঘটনা, ব্যাখ্যামূলক লেখা, সাক্ষাৎকার, মতামত ও মাল্টিমিডিয়া প্রতিবেদন স্পষ্ট পরিচয়সহ এবং দায়িত্বশীলভাবে সূত্র উল্লেখ করে তুলে ধরাই আমাদের উদ্দেশ্য।</p>
<h2>আমরা কী প্রকাশ করি</h2><ul><li>সংবাদ ও বিশেষ প্রতিবেদন</li><li>ব্যাখ্যামূলক ও গবেষণাভিত্তিক লেখা</li><li>সাক্ষাৎকার ও ফিচার</li><li>মতামত ও বিশ্লেষণ (সবসময় আলাদাভাবে চিহ্নিত)</li><li>ছবি ও ভিডিও প্রতিবেদন</li></ul>
<h2>আমাদের অঙ্গীকার</h2><p>আমরা সংবাদ, মতামত ও স্পনসর্ড কনটেন্ট আলাদা রাখি, সূত্র উল্লেখ করি এবং ভুল হলে প্রকাশ্যে সংশোধন করি। বিস্তারিত জানতে আমাদের সম্পাদকীয় নীতিমালা ও সংশোধনী নীতিমালা পড়ুন।</p>$b$);

select pg_temp.pg('contact','bn','যোগাযোগ','আমাদের সঙ্গে যোগাযোগের মাধ্যম।',
$b$<p>আপনার তথ্য, মতামত, সংশোধনের অনুরোধ ও অংশীদারিত্বের প্রস্তাব আমরা স্বাগত জানাই।</p>
<ul><li>ইমেইল: <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a></li><li>ঠিকানা: অনলাইন (চিন্তাঙ্গন শুধুমাত্র ডিজিটাল প্রকাশনা)</li></ul>
<h2>ভুল জানান</h2><p>কোনো প্রতিবেদনে তথ্যগত ভুল দেখলে লিংক ও আপনার প্রস্তাবিত সংশোধনসহ আমাদের লিখুন। আমাদের সংশোধনী নীতিমালা দেখুন।</p>
<h2>অভিযোগ</h2><p>আমাদের কনটেন্ট নিয়ে অভিযোগ থাকলে বিষয়ে "অভিযোগ" লিখে ইমেইল করুন। আমরা ৩ কর্মদিবসের মধ্যে প্রাপ্তিস্বীকার করার চেষ্টা করি।</p>$b$);

select pg_temp.pg('advertising','bn','বিজ্ঞাপন','চিন্তাঙ্গনে বিজ্ঞাপনের তথ্য।',
$b$<p>চিন্তাঙ্গনে সরাসরি বিজ্ঞাপন ও স্পষ্টভাবে চিহ্নিত স্পনসর্ড কনটেন্টের সুযোগ আছে। সব পেইড কনটেন্টে লেবেল থাকে এবং বিজ্ঞাপন কখনো আমাদের সম্পাদকীয় সিদ্ধান্তকে প্রভাবিত করে না।</p>
<h2>সুযোগ</h2><ul><li>নির্বাচিত পেজে ডিসপ্লে বিজ্ঞাপন</li><li>"স্পনসর্ড" লেবেলযুক্ত স্পনসর্ড প্রবন্ধ</li><li>নিউজলেটার ও ভিডিও স্পনসরশিপ (চালু হলে)</li></ul>
<p>যোগাযোগ: <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a>। অনুগ্রহ করে আমাদের বিজ্ঞাপন নীতিমালাও পড়ুন।</p>$b$);

select pg_temp.pg('team','bn','আমাদের দল','চিন্তাঙ্গনের সম্পাদকীয় দল।',
$b$<p>চিন্তাঙ্গনের নেতৃত্বে আছেন প্রতিষ্ঠাতা মোঃ তাহফিজুল ইসলাম। সম্পাদকীয় দল বড় হলে সম্পাদক, প্রতিবেদক ও লেখকদের পরিচিতি এখানে প্রকাশ করা হবে।</p>$b$);

select pg_temp.pg('editorial-policy','bn','সম্পাদকীয় নীতিমালা','আমরা কীভাবে সংবাদ তৈরি ও যাচাই করি।',
$b$<h2>সঠিকতা ও যাচাই</h2><p>যে তথ্য সত্য বলে বিশ্বাস করার কারণ আছে, আমরা কেবল তা-ই প্রকাশ করতে চাই। সম্ভব হলে নির্ভরযোগ্য প্রাথমিক সূত্রে তথ্য যাচাই করি এবং অযাচাইকৃত দাবিকে প্রতিষ্ঠিত তথ্য হিসেবে উপস্থাপন করি না।</p>
<h2>সূত্র</h2><p>যেখানে সম্ভব সূত্রের উল্লেখ ও লিংক দিই। নিরাপত্তার কারণে সূত্র গোপন রাখতে হলে সম্পাদককে অবশ্যই পরিচয় জানতে ও ব্যবহারের অনুমোদন দিতে হবে।</p>
<h2>স্বাধীনতা</h2><p>আমাদের সম্পাদকীয় সিদ্ধান্ত বিজ্ঞাপনদাতা, স্পনসর এবং রাজনৈতিক বা বাণিজ্যিক স্বার্থ থেকে স্বাধীন।</p>
<h2>সংবাদ, মতামত ও স্পনসর্ড কনটেন্ট</h2><p>সংবাদ প্রতিবেদন, বিশ্লেষণ, মতামত ও স্পনসর্ড কনটেন্ট স্পষ্টভাবে চিহ্নিত ও আলাদা রাখা হয়।</p>
<h2>মৌলিকত্ব</h2><p>আমরা অন্য প্রকাশকের লেখা, ছবি বা ভিডিও নকল করি না। ছবি ও মিডিয়া কেবল যথাযথ অধিকার বা লাইসেন্স থাকলে এবং কৃতজ্ঞতা স্বীকারসহ ব্যবহার করা হয়।</p>
<h2>ন্যায্যতা ও মর্যাদা</h2><p>প্রতিবেদনে সমালোচিত ব্যক্তির বক্তব্য নেওয়ার চেষ্টা করি এবং শিশু, অপরাধের শিকার ও ঝুঁকিপূর্ণ মানুষের ক্ষেত্রে বিশেষ সতর্কতা অবলম্বন করি। ঘৃণা বা সহিংসতা উসকে দেয় এমন কনটেন্ট প্রকাশ করি না।</p>
<h2>পর্যালোচনা</h2><p>প্রকাশের আগে লেখা লেখক থেকে সম্পাদকের কাছে যায়। পরিবর্তনের হিসাব (অডিট ট্রেইল) সংরক্ষিত থাকে।</p>$b$);

select pg_temp.pg('corrections-policy','bn','সংশোধনী নীতিমালা','ভুল সংশোধনের নীতি।',
$b$<p>আমরা ভুল দ্রুত ও প্রকাশ্যে সংশোধন করি।</p><ul><li>গুরুতর তথ্যগত ভুল প্রতিবেদনেই সংশোধন করা হয় এবং কী ও কখন বদলানো হয়েছে তা জানিয়ে দৃশ্যমান সংশোধনী-নোট থাকে।</li><li>সামান্য বানান বা টাইপের ভুল নোট ছাড়াই ঠিক করা হতে পারে।</li><li>প্রতিটি সংশোধনের আগের সংস্করণ, সম্পাদক, সময় ও কারণ সংরক্ষিত থাকে।</li><li>কোনো প্রতিবেদন মারাত্মক ত্রুটিপূর্ণ প্রমাণিত হলে ব্যাখ্যাসহ তা প্রত্যাহার করা হতে পারে।</li></ul>
<p>সংশোধনের অনুরোধ জানাতে লিংক ও বিবরণসহ <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> ঠিকানায় লিখুন।</p>$b$);

select pg_temp.pg('privacy-policy','bn','গোপনীয়তা নীতি','আপনার তথ্যের গোপনীয়তা।',
$b$<p><em>সর্বশেষ হালনাগাদ: ১৮ ডিসেম্বর ২০২৬।</em></p>
<h2>আমরা কারা</h2><p>চিন্তাঙ্গন (chintangan.com) পরিচালনা করেন প্রতিষ্ঠাতা মোঃ তাহফিজুল ইসলাম। যোগাযোগ: officialchintangan@gmail.com।</p>
<h2>আমরা কী তথ্য সংগ্রহ করি</h2><ul><li><strong>নিউজলেটার:</strong> সাবস্ক্রাইব করলে কেবল আপনার ইমেইল ও ভাষার পছন্দ।</li><li><strong>যোগাযোগ ফর্ম:</strong> আপনার পাঠানো নাম, ইমেইল ও বার্তা।</li><li><strong>স্টাফ অ্যাকাউন্ট:</strong> দলের সদস্যদের নাম, ইমেইল ও ভূমিকা।</li><li><strong>প্রযুক্তিগত তথ্য:</strong> সাইট চালানো ও সুরক্ষিত রাখতে প্রয়োজনীয় মৌলিক, সমষ্টিগত ব্যবহার-তথ্য।</li></ul>
<h2>কীভাবে ব্যবহার করি</h2><p>আপনার অনুরোধ করা নিউজলেটার পাঠাতে, বার্তার উত্তর দিতে, সাইট চালাতে ও সুরক্ষিত রাখতে এবং কোন কনটেন্ট উপকারী তা বুঝতে। আমরা ব্যক্তিগত তথ্য বিক্রি করি না।</p>
<h2>আপনার পছন্দ ও অধিকার</h2><p>যেকোনো সময় আনসাবস্ক্রাইব করতে পারেন এবং ইমেইল করে আপনার ব্যক্তিগত তথ্য দেখা, সংশোধন বা মুছে ফেলার অনুরোধ করতে পারেন। আমরা বাংলাদেশে বলবৎ তথ্য-সুরক্ষা ও সাইবার-সংক্রান্ত আইন এবং অন্য অঞ্চলের পাঠকদের ক্ষেত্রে তাদের প্রযোজ্য আইন (যেমন ইউরোপীয় ইউনিয়নের পাঠকদের জন্য GDPR) অনুসারে এসব অনুরোধ নিষ্পত্তি করি।</p>
<h2>সংরক্ষণ ও নিরাপত্তা</h2><p>তথ্য আমাদের অবকাঠামো-সেবাদাতাদের কাছে প্রবেশাধিকার-নিয়ন্ত্রণ ও ট্রানজিট-এনক্রিপশনসহ সংরক্ষিত থাকে। কোনো ব্যবস্থাই সম্পূর্ণ নিরাপদ নয়; তাই আমরা যতটা সম্ভব কম তথ্য রাখার চেষ্টা করি।</p>
<h2>শিশু</h2><p>আমাদের সেবা ১৩ বছরের কম বয়সী শিশুদের জন্য নয় এবং আমরা জেনেশুনে তাদের তথ্য সংগ্রহ করি না।</p>
<h2>পরিবর্তন</h2><p>আমাদের চর্চা বদলালে এই পেজ হালনাগাদ করা হবে।</p>$b$);

select pg_temp.pg('terms','bn','ব্যবহারের শর্তাবলি','সাইট ব্যবহারের শর্ত।',
$b$<p><em>সর্বশেষ হালনাগাদ: ১৮ ডিসেম্বর ২০২৬।</em></p>
<h2>সাইট ব্যবহার</h2><p>chintangan.com ব্যবহার করে আপনি আইনসম্মতভাবে ব্যবহার করতে এবং সাইট বা তার তথ্যে বিঘ্ন সৃষ্টি, ক্ষতিকর মাত্রায় স্ক্র্যাপিং বা অননুমোদিত প্রবেশের চেষ্টা না করতে সম্মত হচ্ছেন।</p>
<h2>আমাদের কনটেন্ট</h2><p>ভিন্নভাবে উল্লেখ না থাকলে চিন্তাঙ্গনের লেখা, গ্রাফিক্স ও মিডিয়া আমাদের মালিকানাধীন বা আমাদের জন্য লাইসেন্সকৃত। সূত্র ও লিংকসহ সংক্ষিপ্ত উদ্ধৃতি ব্যবহার করা যাবে; অন্য পুনর্ব্যবহারে আমাদের লিখিত অনুমতি লাগবে। কপিরাইট নীতিমালা দেখুন।</p>
<h2>সঠিকতা</h2><p>আমরা সঠিক হওয়ার চেষ্টা করি, তবে কনটেন্ট "যেমন আছে" ভিত্তিতে দেওয়া হয়। মতামতধর্মী লেখায় লেখকের মত প্রকাশ পায়, যা আমাদের মত নাও হতে পারে।</p>
<h2>বাহ্যিক লিংক</h2><p>আমরা যেসব ওয়েবসাইটের লিংক দিই, সেগুলোর বিষয়বস্তুর দায় আমাদের নয়।</p>
<h2>দায়ের সীমা</h2><p>আইন যতটুকু অনুমতি দেয়, সাইট ব্যবহারজনিত ক্ষতির দায় আমরা বহন করি না।</p>
<h2>প্রযোজ্য আইন</h2><p>এই শর্তাবলি গণপ্রজাতন্ত্রী বাংলাদেশের আইন দ্বারা পরিচালিত।</p>
<h2>পরিবর্তন</h2><p>আমরা শর্তাবলি হালনাগাদ করতে পারি; ব্যবহার চালিয়ে গেলে হালনাগাদকৃত শর্ত মেনে নেওয়া হবে।</p>$b$);

select pg_temp.pg('cookie-policy','bn','কুকি নীতি','কুকি ব্যবহারের তথ্য।',
$b$<p>কুকি হলো আপনার ব্রাউজারে সংরক্ষিত ছোট ফাইল।</p>
<ul><li><strong>অপরিহার্য:</strong> আপনার ভাষা (NEXT_LOCALE), লাইট/ডার্ক থিম মনে রাখা এবং স্টাফদের সাইন-ইন বজায় রাখা।</li><li><strong>অ্যানালিটিক্স ও বিজ্ঞাপন:</strong> বর্তমানে ব্যবহৃত হয় না। চালু করলে প্রয়োজনে আপনার সম্মতি নেব ও এই পেজ হালনাগাদ করব।</li></ul>
<p>ব্রাউজার সেটিংসে কুকি মুছে ফেলতে বা ব্লক করতে পারেন; তবে তখন ভাষা মনে রাখার মতো কিছু সুবিধা কাজ নাও করতে পারে।</p>$b$);

select pg_temp.pg('advertisement-policy','bn','বিজ্ঞাপন নীতিমালা','বিজ্ঞাপন ও স্পনসর্ড কনটেন্টের নিয়ম।',
$b$<ul><li>সব বিজ্ঞাপন ও স্পনসর্ড কনটেন্ট স্পষ্টভাবে চিহ্নিত এবং সম্পাদকীয় কনটেন্ট থেকে আলাদা।</li><li>আমাদের প্রতিবেদন, শিরোনাম বা কভারেজে বিজ্ঞাপনদাতার কোনো প্রভাব নেই।</li><li>বেআইনি, বিভ্রান্তিকর, ঘৃণামূলক, অশ্লীল, কিংবা জুয়া, তামাক, অবৈধ মাদক বা অস্ত্রের প্রচারমূলক বিজ্ঞাপন আমরা গ্রহণ করি না।</li><li>যেকোনো বিজ্ঞাপন প্রত্যাখ্যান বা সরিয়ে দেওয়ার অধিকার আমাদের আছে।</li><li>তৃতীয় পক্ষের বিজ্ঞাপন নেটওয়ার্ক ব্যবহার করলে গোপনীয়তা ও কুকি নীতিতে তা জানানো হবে এবং প্রয়োজনে সম্মতি নেওয়া হবে।</li></ul>$b$);

select pg_temp.pg('copyright-policy','bn','কপিরাইট ও লাইসেন্সিং','কপিরাইট ও কনটেন্ট লাইসেন্স।',
$b$<h2>আমাদের কনটেন্ট</h2><p>© চিন্তাঙ্গন। সর্বস্বত্ব সংরক্ষিত। আমাদের প্রতিবেদনের লিংক আপনি স্বাধীনভাবে শেয়ার করতে পারেন। সূত্র ও লিংকসহ সংক্ষিপ্ত উদ্ধৃতি স্বাগত।</p>
<h2>তৃতীয় পক্ষের উপাদান</h2><p>আমরা ছবি, ভিডিও ও লেখা কেবল তখনই প্রকাশ করি যখন তা আমাদের নিজস্ব, লাইসেন্সকৃত বা অনুমতিপ্রাপ্ত। প্রযোজ্য ক্ষেত্রে কৃতজ্ঞতা ও লাইসেন্সের তথ্য দেখানো হয়।</p>
<h2>লঙ্ঘনের অভিযোগ</h2><p>আপনার কপিরাইটযুক্ত কাজ অনুমতি ছাড়া চিন্তাঙ্গনে এসেছে মনে করলে লিংক, মালিকানার প্রমাণ ও যোগাযোগের তথ্যসহ <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> ঠিকানায় লিখুন। আমরা দ্রুত পর্যালোচনা করে লঙ্ঘনকারী উপাদান সরিয়ে দেব। আমরা বাংলাদেশে বলবৎ কপিরাইট আইন, কপিরাইট আইন ২০২৩ সহ, মেনে চলি।</p>$b$);

insert into public.app_migrations (name) values ('20261218000002_seed_defaults') on conflict do nothing;
