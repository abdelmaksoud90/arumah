/* مولّد آليًا بـscripts/build-public-lab.mjs: نواة محلّل أرومة حرفيًا
   من index.html بين ANALYZER-START/END — لا تحرّره يدويًا أبدًا. */
/* ANALYZER-START */
        /* التحليل كله في المتصفح بلا أي سيرفر. خط الأنابيب لكل كلمة:
           (٠) الضمائر المنفصلة (هو، هم، أنت…) بلا جذر — تُستبعد
           قبل أي مطابقة، وتبقى «مش متعرّف عليها» (لا حرف ولا
           جذر)؛ (١) الحروف (في، من، على، هذا، ذلك، لا، ما، لو،
           لم، لن، هل، يا، أو، بل، إذ، إذا، لئن، لولا، كذلك، أيان،
           ثم، كلا، حتى، لكن، ليت، لعل، أين، متى، كم، أي، سوف،
           كما…) تُصنَّف حرفًا بلا جذر — قبل أي مطابقة، لأن
           التطبيع قد يحوّلها إلى ما يطابق وزنًا أو صيغة موجودة؛
           (٢) مطابقة مباشرة في فهرس الصيغ القرآنية
           (data/word-index.json) — طريق سريع أول، مع متغيرات
           الهمزة (ا ← ء) لصيغ مثل «قرآن» ← «قرءان»؛ (٣) تجريد
           سوابق ولواحق والبحث في الفهرس من جديد (حتى لاحقتين
           + سابقة)؛ (٤) المحلل القواعدي (الميزان الصرفي): تجريد
           سوابق ولواحق ثم مطابقة الباقي على جدول أوزان (42 وزنًا
           صارمًا + مضارعات الأوزان + فعلل/تفعلل للرباعي)، ويُقبل
           الجذر فقط إذا كان موجودًا في data/roots.json؛ وإلا
           «مش متعرّف عليها» بلا أي جذر مخترع. لكل كلمة: التقطيع
           (سوابق | جذع | لواحق)، والجذر، والوزن (بالمطابِق
           الصارم — نسخة مضمّنة من قواعد
           scripts/strict-weights.mjs، مع مضارعات ومقاييس
           رباعية إضافية خاصة بالمحلل)، والنوع (من معجم المشتقات
           data/analyzer-lemmas.json أو من الوزن)، و«مش متأكد»
           عند عدم اليقين بدل التخمين. الفهرس ومعجم المشتقات
           يُجلَبان كسولًا عند فتح صفحة «حلّل نص» لأول مرة فقط —
           لا يُحمَّلان مع الصفحة الرئيسية. الدوال هنا نقية: لا
           تلمس DOM ولا أي متغير عام؛ لذلك يمكن اختبارها في node
           باستخراج هذا المقطع كما هو (scripts/test-analyzer.mjs
           يفعل ذلك). */
        function analyzerNormalize(text) {
          /* نفس تطبيع scripts/build-word-index.mjs حرفيًا — يجب أن
             يبقى متطابقًا معه، وإلا انكسرت المطابقة المباشرة */
          return String(text == null ? '' : text)
            .normalize('NFC')
            .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
            .replace(/[أإآٱ]/g, 'ا')
            .replace(/ى/g, 'ي')
            .replace(/ة/g, 'ه')
            .trim();
        }
        function analyzerTokenize(text) {
          /* تقسيم النص لكلمات مع الاحتفاظ بالصيغة الأصلية كما كتبها
             المستخدم (للعرض) إلى جانب الصيغة المطبَّعة (للمطابقة):
             التقسيم على كل ما ليس حرفًا عربيًا ولا تشكيلًا ولا
             تطويلًا، فيبقى الواو في أول الكلمة ملتصقًا بها (مثل
             «ومكتوب») لتتولى خطوة (ب) تجريده؛ وتُطبع نسخة من كل
             كلمة للمطابقة فقط، فلا يظهر التطبيع في العرض أبدًا.
             تعيد أزواجًا {orig, norm}، وتُحذف الكلمات التي تطبع
             إلى فراغ. */
          return String(text == null ? '' : text)
            .split(/[^\u0621-\u064A\u064B-\u065F\u0670\u0671-\u06D3\u0640]+/)
            .filter(function (t) { return t.length > 0; })
            .map(function (t) { return { orig: t, norm: analyzerNormalize(t) }; })
            .filter(function (p) { return p.norm.length > 0; });
        }
        function analyzerDirect(word, wordIndex) {
          if (!wordIndex) return null;
          return Object.prototype.hasOwnProperty.call(wordIndex, word)
            ? wordIndex[word]
            : null;
        }
        /* متغيرات الهمزة: الألف الممدودة (آ) حرفان (همزة + ألف)
           لا حرف واحد — فـ«قرآن» (بآ) تطابق «قرءان» (بء) في
           الفهرس لا باستبدال الألف بهمزة (قرءن) بل بإدخال همزة
           قبلها (قرءان). فيُجرَّب الإدخال (ءا) أولًا ثم الاستبدال
           (ء) — ويُقبل المتغير فقط إذا وُجد في الفهرس فعلًا، فلا
           يمكن أن يخترع جذرًا. */
        function analyzerHamzaVariants(word) {
          var out = [];
          for (var i = 0; i < word.length; i++) {
            if (word.charAt(i) === 'ا') {
              out.push(word.slice(0, i) + 'ءا' + word.slice(i + 1));
              out.push(word.slice(0, i) + 'ء' + word.slice(i + 1));
            }
          }
          return out;
        }
        /* مطابقة مباشرة + متغيرات همزة: تعيد الجذر أو null.
           المتغير (ا ← ء) لصيغ مثل «قرآن» ← «قرءان»؛ يُجرَّب
           فقط عند فشل المطابقة المباشرة، ويُقبل فقط إذا وُجد
           في الفهرس فعلًا، فلا يمكن أن يخترع جذرًا. */
        function analyzerDirectWithHamza(word, wordIndex) {
          var hit = analyzerDirect(word, wordIndex);
          if (hit) return hit;
          var variants = analyzerHamzaVariants(word);
          for (var i = 0; i < variants.length; i++) {
            hit = analyzerDirect(variants[i], wordIndex);
            if (hit) return hit;
          }
          return null;
        }
        var ANALYZER_PREFIXES = ['ال', 'و', 'ف', 'ب', 'ك', 'ل', 'س'];
        var ANALYZER_SUFFIXES = ['هما', 'كما', 'ها', 'هم', 'هن', 'كم', 'كن', 'نا', 'ني', 'ون', 'ين', 'ات', 'ان', 'تم', 'تن', 'وا', 'ي', 'ك', 'ه', 'ت', 'ة'];
        /* (ب) تجريد السوابق واللواحق بالتكرار: بحث بالعرض (BFS) على
           كل تركيبات التجريد — بعد كل تجريد يُجرَّب الفهرس من جديد
           (مع متغيرات الهمزة). بعد تجريد لاحقة قد تكون التاء الأخيرة
           أصلها تاء مربوطة (مثل «مكتبتها» ← «مكتبت»)، فيُجرَّب أيضًا
           تحويل التاء الأخيرة إلى هاء. البادئات مرتبة من الأطول (الـ
           قبل لـ). النتيجة {root, remainder, prefixes, suffixes,
           teVariant}: remainder هي الصيغة المتبقية بعد التجريد
           (المطبَّعة — وهي مفتاح البحث في المعجم)، وprefixes/
           suffixes هما ما جُرّد (بالترتيب كما في الكلمة)،
           وteVariant صحيحة إذا جاءت المطابقة عبر تحويل تاء ← هاء
           (فالتاء الأخيرة أصلها ة). */
        function analyzerStripLookup(word, wordIndex) {
          var seen = {};
          var queue = [{ form: word, prefixes: [], suffixes: [], teVariant: false }];
          seen[word] = true;
          while (queue.length > 0) {
            var node = queue.shift();
            var cur = node.form;
            if (cur.length >= 2) {
              var hit = analyzerDirectWithHamza(cur, wordIndex);
              if (hit) {
                /* تاء مربوطة مُدرَكة تاءً: إذا كان الباقي ينتهي
                   بتاء وصيغة الـة منه في الفهرس بالجذر نفسه
                   (رحمت/رحمه ← ر-ح-م)، فالتاء أصلها ة — فيُعرض
                   الجذع بالـة. أما تاء الفعل (كتبت) فصيغة الـة
                   منها ليست في الفهرس، فتبقى تاءً. */
                var isTe = node.teVariant;
                if (!isTe && cur.length >= 3 && cur.charAt(cur.length - 1) === 'ت') {
                  var teForm = cur.slice(0, -1) + 'ه';
                  if (analyzerDirect(teForm, wordIndex) === hit) isTe = true;
                }
                return { root: hit, remainder: cur, prefixes: node.prefixes, suffixes: node.suffixes, teVariant: isTe };
              }
            }
            /* متغير التاء/الهاء: بعد تجريد لاحقة قد تكون التاء الأخيرة
               أصلها ة (مطبّعة إلى هاء) */
            if (cur.length >= 3 && cur.charAt(cur.length - 1) === 'ت') {
              var variant = cur.slice(0, -1) + 'ه';
              if (!seen[variant]) {
                seen[variant] = true;
                queue.push({ form: variant, prefixes: node.prefixes, suffixes: node.suffixes, teVariant: true });
              }
            }
            var i, rest;
            for (i = 0; i < ANALYZER_PREFIXES.length; i++) {
              var p = ANALYZER_PREFIXES[i];
              if (cur.length > p.length + 1 && cur.indexOf(p) === 0) {
                rest = cur.slice(p.length);
                if (!seen[rest]) {
                  seen[rest] = true;
                  queue.push({ form: rest, prefixes: node.prefixes.concat([p]), suffixes: node.suffixes, teVariant: node.teVariant });
                }
              }
            }
            for (i = 0; i < ANALYZER_SUFFIXES.length; i++) {
              var s = ANALYZER_SUFFIXES[i];
              if (cur.length > s.length + 1 && cur.slice(-s.length) === s) {
                rest = cur.slice(0, -s.length);
                if (!seen[rest]) {
                  seen[rest] = true;
                  queue.push({ form: rest, prefixes: node.prefixes, suffixes: [s].concat(node.suffixes), teVariant: node.teVariant });
                }
              }
            }
          }
          return null;
        }
        /* ——— حروف وأدوات بلا جذر ——— */
        /* تُرفض قبل أي مطابقة، لأن التطبيع قد يحوّلها إلى ما يطابق
           وزنًا أو صيغة موجودة (مثل «على» ← «علي» ← فعل ← ع-ل-ي
           ≡ ع-ل-و الموجودة، و«فيها» ← فاعل ← ف-ه-و الموجودة،
           و«عليه» ← «علي» في الفهرس). القاعدة عامة لا قائمة أربع
           كلمات: حرف أساس + واو عطف اختيارية في الأول + لاحقة
           ضمير اختيارية في الآخر. كلها على الصيغة المطبَّعة
           (على ← علي). «كلا» تُرفَض هنا رغم وجودها في الفهرس
           (ك-ل-ل) — لأنها حرف ردع لا من الجذر ك-ل-ل؛ قرار صريح
           موثَّق في التقرير. أما «إلا» (أ-ل-ل) و«إذن» (أ-ذ-ن)
           و«كيف» (ك-ي-ف) و«قد» (ق-د-د) و«لما» (ل-م-م) و«كلما»
           (ك-ل-ل) و«بعدما» (ب-ع-د) فهي في الفهرس بجذر مسجَّل،
           والفهرس أولى — فلا تُضاف هنا. */
        var ANALYZER_PARTICLE_BASES = ['في', 'من', 'علي', 'الي', 'عن', 'هذا', 'ذلك', 'ان', 'ل', 'ب',
          'لا', 'ما', 'لو', 'لم', 'لن', 'هل', 'يا', 'او', 'بل', 'اذ', 'اذا', 'لئن', 'لولا',
          'كذلك', 'ايان', 'ثم', 'كلا', 'حتي', 'لكن', 'ليت', 'لعل', 'اين', 'متي', 'كم', 'اي',
          'سوف', 'كما'];
        /* مركّبات حرفية كاملة (حرف + ما/من…) تُطابَق كما هي بلا
           تجريد: بما، فيما، مما، ممن، فما، فلولا، أفمن، أما، عما،
           إنما، أينما، حينما، بينما، عندما، قبلما. كلها غائبة عن
           الفهرس — فلا تُزاحم جذرًا مسجلًا. */
        var ANALYZER_PARTICLE_COMPOUNDS = ['بما', 'فيما', 'مما', 'ممن', 'فما', 'فلولا', 'افمن', 'لقد', 'فلقد', 'فقد',
          'اما', 'عما', 'انما', 'اينما', 'حينما', 'بينما', 'عندما', 'قبلما'];
        var ANALYZER_PRONOUN_SUFFIXES = ['هما', 'هم', 'هن', 'كما', 'كم', 'كن', 'نا', 'ني', 'ي', 'ك', 'ه', 'ها'];
        /* أسس حرفية تقبل لاحقة ضمير فعلًا (حروف جر وإنّ وأخواتها):
           تجريد لاحقة ضمير عنها يعطي الحرف نفسه لا كلمة — فـ«منها»
           و«عليها» و«فيهم» حروف لا كلمات. أما «ني» فلا تلحق حروف
           الجر أبدًا (تلحق إنّ والأفعال والأسماء) — فـ«بني» ليست
           باءً + ني. تُستعمل في ضابط الإنقاذ بالألفاظ فقط. */
        var ANALYZER_PRONOUN_TAKING_BASES = ['في', 'من', 'علي', 'الي', 'عن', 'ب', 'ل', 'ك',
          'ان', 'لعل', 'ليت', 'لكن'];
        /* دخيل حديث موثّق (دورة 3، توسيع من 32): كلمات أجنبية حديثة
           لا جذر عربي مسجل لها — تُعلن «دخيل حديث» بدل سرقة جذر
           قواعدي بثقة (تلفزيون/موبايل/راديو كانت مجهولة بلا إعلان،
           وتابلت/كابل/بنطلون/فيروس كانت تُسرق لجذور غلط). القائمة
           مغلقة ومفحوصة ضد فهرس الصيغ وخريطة اللمّات: لا كلمة فيها
           بمفتاح مسجل (رجيم استُبعدت لأنها في الفهرس ر-ج-م)،
           والمعرّب المتنازع خارجها عمدًا (قهوة/فندق/كنبة/كشكول/
           بطارية) فيبقى بغير يقين لا بيقين دخيل. لاتيه استُبعدت:
           مطبَّعها يصادم لَآتِيَةٌ القرآنية. ليست شاملة. */
        var ANALYZER_LOANWORDS=('انترنت لابتوب فيديو تليفون كاميرا بلكونه جراج موتور ماوس كارتون مكرونه كافيه بوفيه فاتوره ترام مترو ليزر درون بوست ترند زوم اكونت كلاود نيون فيشه سينما فيسبوك منيو سيلفي لايك بنك صابون '+
          'كمبيوتر تلفزيون تليفزيون تلفون موبايل راديو تابلت وايفاي بلوتوث كيبورد برنتر سكانر ميكروفون هيدفون كابل سيرفر سوفتوير هاردوير ابليكيشن ايميل شات جروب كومنت هاشتاج يوتيوب واتساب تيكتوك انستجرام انستغرام تويتر جوجل ايفون اندرويد '+
          'اوتوبيس اتوبيس تاكسي ميكروباص موتوسيكل سكوتر تريلا بيتزا برجر ساندويتش سندويتش كاتشب مايونيز شيبسي كولا بيبسي نسكافيه كابتشينو اسبريسو سوشي باستا اسانسير فريزر ميكروويف كيتل توستر جاكيت بنطلون تيشرت تيشيرت شورت كوتشي '+
          'دوسيه فايل فيزا كاش دولار يورو كابتن كوتش اوفسايد ماتش ستاد فيتامين بروتين كالسيوم انسولين بنسلين اسبرين فيروس بكتيريا هرمون اوبرا باليه جيتار بيانو درامز كارت سيناريو دكتور يوتيوبر بلوجر سناب ريتويت ديسلايك فولو بلوك ستوري ريلز '+
          'شوكولاته كاكاو فانيليا كراميل دونات كرواسون وافل سموزي موكا ديكور اكسسوار مكياج روج شامبو سشوار بوتاجاز انتريه نيش كومودينو اباجوره بلوزه كرافته جوانتي بيزنس ماركتنج اونلاين اوفلاين ديليفري اوردر كوبون براند ستايل موضه '+
          'ابديت داونلود لينك باسورد يوزر بروفايل سكرين تاتش وايرلس فلاش ميتنج دايت كيتو جيم كارديو يوجا كلينك روشته اوبر تروسيكل فيسبا ليموزين سيدان اوتوماتيك مانيوال فرامل كلاكس دبرياج فتيس كاوتش جنط كورس دبلومه ماجستير دكتوراه '+
          'بكالوريوس ليسانس سيمنار سكشن بروسيسور مونيتور بروجيكتور راوتر مودم سمارت').split(' ');
        function analyzerIsLoanword(w){
          /* تجريد ال التعريف ومركّباتها؛ واو/فاء العطف فقط لباقٍ
             طويل (≥5) حتى لا تُسرق كلمة عربية قصيرة (فروج ≠ ف+روج،
             بروج ≠ ب+روج — كشفها فحص المحاكاة). */
          var s = w.replace(/^(?:وال|فال|بال|كال|لل|ال)/, '');
          if (s === w && (w.charAt(0) === 'و' || w.charAt(0) === 'ف') && w.length - 1 >= 5) s = w.slice(1);
          if (ANALYZER_LOANWORDS.indexOf(w) !== -1 || ANALYZER_LOANWORDS.indexOf(s) !== -1) return true;
          /* جمع المؤنث السالم للدخيل (موبايلات/كمبيوترات/جروبات):
             يُقبل فقط إن كان الجذع نفسه في القائمة المغلقة. */
          if (s.length > 4 && s.slice(-2) === 'ات' &&
              ANALYZER_LOANWORDS.indexOf(s.slice(0, -2)) !== -1) return true;
          return false;
        }
        /* ——— حسم متجانسات الرسم بالتشكيل/الرسم الحرفي (دورة 3) ———
           الـ27 متجانسًا الباقية: قراءة الفهرس أساسية للعارية وقراءة
           اللفظ بديل معلن، وقلب الأساسي ينقل الخطأ بين المحاكاتين.
           الحسم الصادق: حين يحمل الرسم نفسه الدليل (تشكيل حاسم أو
           حرف يميّز: ى/ي، همزة، ة/ه) يُحسم به — لا بلا دليل أبدًا،
           فالعارية كما هي تمامًا (المحاكاتان ثابتتان). ستة متجانسات
           قراءةُ لفظها المشكَّلة توكنٌ قرآني ذهبُه بمفتاح مطبَّع على
           قراءة الفهرس (أَبَىٰ/مُتِمُّ/تَرْكَنُ/وَرَدَ/أَهْلَكَ/امْرَأَ)
           فلا تُقلب — قلبها يكسر ذهب المصحف المعلن — بل تُعلن قراءتها
           بديلًا صريحًا (analyzerHomographAlternative) لا مخفيًا.
           غاشية بلا حسم ممكن (التشكيل واحد للقراءتين)؛ يغاث/اقل/قل
           محسومة أصلًا بالرسم/الشدة. الجدول مغلق على الـ27. */
        var ANALYZER_HOMOGRAPH_FLIP = [
          ['ابي', /^ابى$/, 'أ-ب-ي'],
          ['ايد', /^أَيِّد[ً-ٰٟ]*$/, 'أ-ي-د'],
          ['يجار', /^ي?جأر[ً-ٰٟ]*$/, 'ج-أ-ر'],
          ['يجار', /^يَجْأَر[ً-ٰٟ]*$/, 'ج-أ-ر'],
          ['ربي', /^ربى$/, 'ر-ب-و'],
          ['ربي', /^رَبَّىٰ?$/, 'ر-ب-و'],
          ['ربي', /^رُبِّيَ?$/, 'ر-ب-و'],
          ['مرضي', /^مَرْضِيّ[ً-ٰٟ]*$/, 'ر-ض-ي'],
          ['يعد', /^يَعْد[ُْ]?$/, 'ع-د-و'],
          ['فات', /^فَات[َْ]?$/, 'ف-و-ت'],
          ['كفي', /^كَفِّي[ً-ٰٟ]*$/, 'ك-ف-ف'],
          ['الباب', /^أَلْبَاب[ً-ٰٟ]*$/, 'ل-ب-ب'],
          ['الحق', /^أَلْحَقَ$/, 'ل-ح-ق'],
          ['الحق', /^أَلْحِقْ$/, 'ل-ح-ق'],
          ['لات', /^لَاتَ$/, 'ل-و-ت'],
          ['امرا', /^امرأ$/, 'م-ر-أ'],
          ['نسل', /^نَسْل[ً-ٰٟ]*$/, 'ن-س-ل'],
          ['نسل', /^نَسَلَ$/, 'ن-س-ل'],
          ['انسيا', /^أُنْسِيَا$/, 'ن-س-و'],
          ['نقص', /^نَقْص[ً-ٰٟ]*$/, 'ن-ق-ص'],
          ['اهله', /^اهلة$/, 'ه-ل-ل'],
          ['اهله', /^أَهِلَّة[ً-ٰٟ]*$/, 'ه-ل-ل'],
          ['ورد', /^وَرْد[ً-ٰٟ]*$/, 'و-ر-د'],
          ['وصل', /^وَصَلَ$/, 'و-ص-ل'],
          ['وصل', /^وَصَّلَ$/, 'و-ص-ل'],
          ['وصل', /^وَصِلْ$/, 'و-ص-ل'],
          ['واعد', /^وَاعَدَ$/, 'و-ع-د'],
          ['وكل', /^وَكَّلَ$/, 'و-ك-ل'],
          ['وكل', /^وَكِّلْ$/, 'و-ك-ل']
        ];
        var ANALYZER_HOMOGRAPH_ALT = [
          ['ابي', /^أَبَىٰ?$/, 'أ-ب-ي'],
          ['متم', /^مُتِمّ[ً-ٰٟ]*$/, 'ت-م-م'],
          ['تركن', /^تَرْكَن[ً-ٰٟ]*$/, 'ر-ك-ن'],
          ['ورد', /^وَرَدَ$/, 'و-ر-د'],
          ['اهلك', /^أَهْلَكَ$/, 'ه-ل-ك'],
          ['امرا', /^امْرَأ[ً-ٰٟ]*$/, 'م-ر-أ'],
          ['وكل', /^وُكِّلَ$/, 'و-ك-ل']
        ];
        function analyzerHomographLookup(table, orig, norm) {
          if (!orig || !norm) return null;
          for (var i = 0; i < table.length; i++) {
            if (table[i][0] === norm && table[i][1].test(orig)) return table[i][2];
          }
          return null;
        }
        function analyzerHomographDiacritic(orig, norm) {
          return analyzerHomographLookup(ANALYZER_HOMOGRAPH_FLIP, orig, norm);
        }
        function analyzerHomographAlternative(orig, norm) {
          return analyzerHomographLookup(ANALYZER_HOMOGRAPH_ALT, orig, norm);
        }
        function analyzerIsParticle(word) {
          var w = word;
          if (w.charAt(0) === 'و') w = w.slice(1);
          if (ANALYZER_PARTICLE_COMPOUNDS.indexOf(w) !== -1) return true;
          if (ANALYZER_PARTICLE_BASES.indexOf(w) !== -1) return true;
          for (var i = 0; i < ANALYZER_PRONOUN_SUFFIXES.length; i++) {
            var s = ANALYZER_PRONOUN_SUFFIXES[i];
            if (w.length > s.length && w.slice(-s.length) === s) {
              if (ANALYZER_PARTICLE_BASES.indexOf(w.slice(0, -s.length)) !== -1) return true;
            }
          }
          return false;
        }
        /* حروف السوابق — §34: قايمة مغلقة للنوى الحرفية والضميرية
           (من، هم، ان، ما، ها، ه، دي) تُفحص قبل أي مطابقة أوزان؛
           لو الكلمة = سابقة (و/ف/ل/ب/ك) + نواة ← حرف بلا جذر
           وبلا وزن. النواة «ان» بشرط الهمزة في الرسم الأصلي
           (أ/إ) — فَإِنَّ/بِأَنَّ/لِأَنَّ حرف، أما فَانٍ (55:26،
           بلا همزة) فيبقى ف-ن-ي؛ ونفس الشرط يحمي كَانَ (بلا
           همزة) تلقائيًا. «نا» و«ك» خارج القايمة (تكسرون كنا/فك).
           الفرز بالرسم، نفس تقنية «آية» في بند «ية». */
        var ANALYZER_PREFIX_PARTICLE_NUCLEI = ['من', 'هم', 'ان', 'ما', 'ها', 'ه', 'دي'];
        function analyzerIsPrefixedParticle(word, bare) {
          var c = word.charAt(0);
          if (c !== 'و' && c !== 'ف' && c !== 'ل' && c !== 'ب' && c !== 'ك') return false;
          var nucleus = word.slice(1);
          if (ANALYZER_PREFIX_PARTICLE_NUCLEI.indexOf(nucleus) === -1) return false;
          if (nucleus === 'ان') {
            if (bare.indexOf('أ') === -1 && bare.indexOf('إ') === -1) return false;
          }
          return true;
        }
        /* الضمائر المنفصلة بلا جذر — تُستبعد قبل أي مطابقة وتبقى
           «مش متعرّف عليها» (لا حرف ولا جذر). ضرورية لأن الفهرس
           يخزّن «هم» ← ه-م-م (مصنِّف آلي)، والضمير ليس من الجذر
           ه-م-م. تُقبل مع واو عطف اختيارية في الأول. */
        var ANALYZER_PRONOUNS = ['هو', 'هي', 'هم', 'هن', 'هما', 'انا', 'نحن', 'انت', 'انتم', 'انتن',
          'انتما', 'اياي', 'ايانا', 'اياك', 'اياكما', 'اياكم', 'اياكن', 'اياه', 'اياها',
          'اياهما', 'اياهم', 'اياهن'];
        function analyzerIsPronoun(word) {
          var w = word;
          if (w.charAt(0) === 'و') w = w.slice(1);
          return ANALYZER_PRONOUNS.indexOf(w) !== -1;
        }
        /* سوابق المحلل القواعدي — الأطول أولًا؛ تُجرَّب مع التجريد
           وبدونه. القائمة بلا أي همزة: الهمزة في أول الكلمة حرف
           أصلي (حرف من الوزن أو من الجذر) وليست سابقة أبدًا. */
        var ANALYZER_RULE_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ف', 'ب', 'ك', 'ل', 'س'];
        var ANALYZER_RULE_SUFFIXES = ['ها', 'هما', 'هم', 'هن', 'كما', 'كم', 'كن', 'نا', 'ني', 'ي', 'ك', 'ه', 'ت', 'تم', 'تن', 'وا', 'ون', 'ين', 'ان', 'ات', 'ة', 'ا'];
        /* جدول الأوزان للمطابقة الأمامية (إيجاد الجذر فقط — الوزن
           المعروض يأتي من المطابِق الصارم أدناه): 42 وزنًا صارمًا
           + مضارعات الأوزان (يستفعل، يفتعل، يتفعّل، يتفاعل،
           ينفعل — للمضارع من صيغ استفعل/افتعل/تفعّل/تفاعل/
           انفعل، فالمضارع صيغة مصرَّفة لا لفظ معجمي فلم تدخل
           الجدول الصارم) + فعلل/تفعلل (للجذور الرباعية).
           مرتبة بالأطول (بعد توسيع الشدة) ثم الأكثر حروفًا ثابتة
           ثم ترتيب الجدول الصارم — نفس أسبقية المطابِق الصارم.
           ملحوظة: بعد التطبيع تنهار الأوزان المشدّدة على نظائرها
           بلا شدة (فعّل ← فعل، مفعّل ← مفعل، فعّال ← فعال،
           تفعّل ← تفعل، يفعّل ← يفعل) — فالمطابقة الأمامية
           لا تميّزها؛ التمييز في الوزن المعروض يأتي من الشدة
           المحفوظة في المطابِق الصارم. */
        /* الجدول الأمامي للأوزان (مرتَّب بالأطول أولًا ثم بالأكثر
           حروفًا ثابتة ثم بترتيب الجدول الصارم): لا تكرار
           لاسمين بعد التطبيع — «فعّل/مفعّل/فعّال/تفعّل/يفعّل»
           تُطبع فعّل/مفعل/فعال/تفعل/يفعل فتتعارض مع الصيغ بلا
           شدة؛ الاسم بلا شدة هو المعروض، والشدة يُعرفها
           المطابِق الصارم من حروف الكلمة نفسها. */
        var ANALYZER_WEIGHTS = [
          'استفعال', 'استفعل', 'مستفعل', 'متفاعل', 'فاعلون', 'فاعلين', 'مفعولة', 'مفاعيل', 'مفاعلة',
          'افتعال', 'انفعال', 'أفعلاء', 'يستفعل', 'يتفاعل', 'يتفعّل', 'يفاعل', 'تفاعل',
          'انفعل', 'افتعل', 'فاعلة', 'مفعول', 'فعالة', 'مفعال', 'مفعلة', 'متفعل', 'مفتعل', 'أفعال', 'فعلان',
          'فواعل', 'فعائل', 'أفاعل', 'مفاعل', 'تفعيل', 'يفتعل', 'ينفعل', 'تفعلل',
          'فاعل', 'يفعل (مضارع)', 'أفعل', 'فعيل', 'فعال', 'فعول',
          'مفعل', 'تفعل', 'فعلة', 'فعلل', 'فعل'
        ];
        /* مطابقة كلمة (مطبَّعة) على وزن (مطبَّع): تعيد حروف الجذر
           الثلاثة من الكلمة، أو null. ف/ع/ل خانات تستهلك حرفًا واحدًا
           من الكلمة؛ حرف النمط الثابت (ومنها حروف العلة الثابتة
           كألف «فاعل» وواو «مفعول») يجب أن يطابق حرف الكلمة
           تمامًا — بلا تبادل (وإلا لطابقت «أفعال» كلمة «يسال»
           بيائها بدل ألفها، و«يفاعل» كلمة «ازواج» بألفها بدل
           يائها)؛ ولا يُتخطَّى إلا ألف المصدر الأخيرة قبل اللام
           (استفعال/افتعال/انفعال/أفعال تطابق صيغة الفعل بلا تلك
           الألف — وallowSkip صحيحة لتلك الأوزان الأربعة فقط،
           فلا يسرق «مفعال» كلمة «مكتب» بتخطّي ألفه)؛ ويجب
           استهلاك كل حروف الكلمة وكل خانات الوزن. لا معادلة
           ة ≡ ت هنا: التاء المربوطة المُدرَكة تاءً تُعالَج صراحةً
           في التقطيع (تُعاد ةً إذا وليها ضمير)، لا في المطابقة
           (وإلا لطابقت «فعلة» كلمة «كتبت» فصارت فعلًا اسمًا). */
        function analyzerMatchWeight(word, weight, allowSkip) {
          var w = word.split('');
          var p = weight.split('');
          function isVowel(c) { return c === 'ا' || c === 'و' || c === 'ي'; }
          function rec(i, j, caps) {
            if (j === p.length) return i === w.length ? caps : null;
            var pc = p[j];
            if (pc === 'ف' || pc === 'ع' || pc === 'ل') {
              if (i >= w.length) return null;
              return rec(i + 1, j + 1, caps.concat([w[i]]));
            }
            if (isVowel(pc)) {
              if (i < w.length && w[i] === pc) {
                return rec(i + 1, j + 1, caps);
              }
              /* تخطّي ألف المصدر الأخيرة قبل لام الجذر — مقيَّد
                 بأوزان المصدر الأربعة فقط (allowSkip). */
              if (allowSkip && pc === 'ا' && j + 1 < p.length && p[j + 1] === 'ل') {
                return rec(i, j + 1, caps);
              }
              return null;
            }
            if (i >= w.length) return null;
            if (w[i] === pc) return rec(i + 1, j + 1, caps);
            return null;
          }
          return rec(0, 0, []);
        }
        /* كل تركيبات التجريد (سابقة واحدة أو لا شيء) × (لاحقة واحدة
           أو لاحقتان أو لا شيء)، مرتبة بأقل حروف مجرّدة أولًا ثم
           بأطول سابقة ثم بأطول لاحقة — ترتيب حتمي. اللاحقتان
           ضروريتان لصيغ مثل «بمفرداتها» (ب + مفرد + ات + ها) و
           «فاستغفرناهم» (ف + استغفر + نا + هم). الباقي لا يقل عن
           3 حروف. تعيد {rest, pre, suffixes} حيث pre السابقة
           ('' إن لم توجد) وsuffixes اللواحق بالترتيب كما في الكلمة
           (الأقرب للجذع أولًا). */
        function analyzerStripCombos(word) {
          var combos = [];
          var seen = {};
          var prefixes = [''].concat(ANALYZER_RULE_PREFIXES);
          var suffixes = [''].concat(ANALYZER_RULE_SUFFIXES);
          for (var pi = 0; pi < prefixes.length; pi++) {
            var pre = prefixes[pi];
            if (pre && word.indexOf(pre) !== 0) continue;
            var afterPre = pre ? word.slice(pre.length) : word;
            for (var si = 0; si < suffixes.length; si++) {
              var s1 = suffixes[si];
              if (s1 && afterPre.slice(-s1.length) !== s1) continue;
              var afterS1 = s1 ? afterPre.slice(0, -s1.length) : afterPre;
              var suffixLists = [[s1]];
              if (s1) {
                for (var sj = 0; sj < suffixes.length; sj++) {
                  var s2 = suffixes[sj];
                  if (!s2) continue;
                  /* لا تُقسَّم لاحقة موجودة كاملة (ات ← ا+ت):
                     اللاحقة الواحدة أولى من تقسيمها حرفين. */
                  if (suffixes.indexOf(s2 + s1) !== -1) continue;
                  if (afterS1.slice(-s2.length) === s2) suffixLists.push([s2, s1]);
                }
              }
              for (var li = 0; li < suffixLists.length; li++) {
                var sufs = suffixLists[li];
                var rest = afterS1;
                if (sufs.length === 2) rest = afterS1.slice(0, -sufs[0].length);
                if (rest.length < 3) continue;
                var stripped = pre.length + (s1 ? s1.length : 0) + (sufs.length === 2 ? sufs[0].length : 0);
                var key = pre + '|' + sufs.join('+');
                if (seen[key]) continue;
                seen[key] = true;
                combos.push({ rest: rest, pre: pre, suffixes: sufs.filter(function (x) { return !!x; }), stripped: stripped, preLen: pre.length });
              }
            }
          }
          combos.sort(function (a, b) {
            /* ترتيب حتمي: تركيبات بلا سابقة أولًا (فاللاحقة —
               وخصوصًا لواحق الفعل كـ ت/ا/ون — أوثق من سابقة
               من حرف واحد قد تكون حرفًا من الجذر نفسه، مثل كاف
               «كتبتا» التي ليست حرف جر بل أول الجذر ك-ت-ب)، ثم
               بأقل حروف مجرّدة، ثم بأطول سابقة، ثم بأطول لاحقة،
               ثم بأقل عدد لواحق. */
            var aPre = a.preLen > 0 ? 1 : 0;
            var bPre = b.preLen > 0 ? 1 : 0;
            return aPre - bPre || a.stripped - b.stripped || b.preLen - a.preLen || (b.suffixes.join('').length - a.suffixes.join('').length) || (a.suffixes.length - b.suffixes.length);
          });
          return combos;
        }
        /* مفتاح الجذر للمقارنة: تطبيع الخطوة (١) نفسه على الطرفين
           (أ إ آ ← ا، ى ← ي، ة ← ه) + توحيد مقاعد الهمزة (ء ؤ ئ ←
           ا؛ الجذور المسجلة لا تستخدم إلا أ) + توحيد الحرف الأخير
           (و/ي/ا ← و). التطبيع على الطرفين إلزامي: حرف الجذر في
           الكلمة يأتي مطبَّعًا (أ ← ا) بينما المسجل يأتي بهمزته. */
        function analyzerRootKey(letters) {
          var s = analyzerNormalize(letters.join('')).replace(/[ءؤئ]/g, 'ا');
          var last = s.charAt(s.length - 1);
          if (last === 'و' || last === 'ي' || last === 'ا') s = s.slice(0, -1) + 'و';
          return s;
        }
        /* فهرس الجذور المسجلة: مفتاح مطبَّع ← قائمة الجذور المسجلة
           (بصيغة ك-ت-ب) مرتبة أبجديًا. البحث يفضّل الجذر المسجل
           المطابق للمرشح حرفيًا، وإلا الأول أبجديًا. */
        function analyzerBuildRootIndex(roots) {
          var byKey = {};
          var counts = {};
          (roots || []).forEach(function (d) {
            var letters = (d.letters && d.letters.length ? d.letters : String(d.root || '').split(''));
            if (!letters.length) return;
            var hyph = letters.join('-');
            counts[hyph] = d.quranCount || 0;
            var key = analyzerRootKey(letters);
            if (!byKey[key]) byKey[key] = [];
            if (byKey[key].indexOf(hyph) === -1) byKey[key].push(hyph);
          });
          Object.keys(byKey).forEach(function (k) { byKey[k].sort(); });
          return {
            lookup: function (candLetters) {
              var key = analyzerRootKey(candLetters);
              var list = byKey[key];
              if (!list || !list.length) return null;
              var candHyph = candLetters.join('-');
              for (var i = 0; i < list.length; i++) {
                if (list[i] === candHyph) return list[i];
              }
              return list[0];
            },
            /* هل الجذر (بصيغة ك-ت-ب) مسجَّل حرفيًا في roots.json؟
               مطابقة حرفية لا مفتاحًا موحَّدًا — فـ lookup يعيد
               أول مسجل تحت المفتاح الموحَّد حتى لو اختلف حرفه
               الأخير (و/ي/ا)، أما قاعدة «اة» فتحتاج أن تعرف هل
               المتغير بعينه (و ثم ي ثم أ) مسجل أم لا. */
            has: function (hyph) {
              var letters = String(hyph || '').split('-').filter(function (x) { return !!x; });
              if (!letters.length) return false;
              var list = byKey[analyzerRootKey(letters)];
              return !!list && list.indexOf(hyph) !== -1;
            },
            /* عدد ورود الجذر القرآني كما في roots.json — دليل
               قاعدة الأجوف عند تنازع الواو والياء والهمزة. */
            count: function (hyph) { return counts[hyph] || 0; }
          };
        }
        /* الجذر المعروض: الجذر المسجل كما هو، إلا إذا كان حرفه
           الأخير حرف علة (و/ي/ا) وكان حرف الكلمة الأخير حرف علة
           مختلفًا — فيُعرض حرف الكلمة (مثل «قوي» للجذر المسجل
           «قوو»)، ويبقى الرابط على الجذر المسجل. */
        function analyzerDisplayRoot(candLetters, recordedHyph) {
          var rec = recordedHyph.split('-');
          var last = candLetters[candLetters.length - 1];
          var recLast = rec[rec.length - 1];
          if ((last === 'و' || last === 'ي' || last === 'ا') &&
              (recLast === 'و' || recLast === 'ي' || recLast === 'ا') &&
              recLast !== last) {
            rec[rec.length - 1] = last;
          }
          return rec.join('-');
        }
        /* تحليل كلمة واحدة قواعديًا: الأوزان حلقة خارجية وتركيبات
           التجريد حلقة داخلية، فأول وزن يطابق جذرًا موجودًا يفوز
           ولا يُجرَّب أي وزن أقصر بعده. تعيد {display, recorded,
           weight, combo} أو null — وcombo هي تركيبة التجريد
           الفائزة (للتقطيع). */
        /* الجذر المفضَّل لكلمة منتهية بـ«اة»: جرّب الجذر بآخره و،
           ثم ي، ثم أ — ورجّح أول واحد مسجل حرفيًا في roots.json
           (عبر rootIndex.has). تعيد الجذر المفضَّل بصيغة ك-ت-ب
           أو null إن لم يوجد أيٌّ من الثلاثة مسجلًا — فيُترَك
           السلوك الحالي بلا أي تغيير. */
        function analyzerAtePreferredRoot(caps, rootIndex) {
          if (!rootIndex || typeof rootIndex.has !== 'function') return null;
          var finals = ['و', 'ي', 'ا'];
          for (var i = 0; i < finals.length; i++) {
            var cand = caps.slice(0, -1).concat([finals[i]]).join('-');
            if (rootIndex.has(cand)) return cand;
          }
          return null;
        }
        /* قاعدة الشدة المضيَّقة (§38 — بوابة §37 (ز)): لو الكلمة
           المكتوبة فيها شدة على حرف، والحرف ده مش متكرر في الجذر
           المرجَع، وفيه جذر بنفس الحرف متكرر في الموضع ده،
           والهيكل بعد شيل سابقة واحدة يبدأ بـ«أ» — يتقدَّم الجذر
           المضعّف. المرشَّح يُبنى من هيكل الكلمة العاري (بعد شيل
           سابقة واحدة): [أ]C1C2ّ ← C1-C2-C2، [أ]C1ّ ← أ-C1-C1؛
           شدة مش على الحرف الأخير ← بلا مرشَّح. تعيد الجذر
           المضعّف بصيغة ك-ت-ب أو null. مطابقة حرفية لمنطق محاكاة
           البوابة (/tmp/s37-shadda-gate4.mjs) — فأي انحراف عنه
           يظهر فورًا في بوابة القبول (5 صيغ / 8 توكنات). */
        var ANALYZER_SHADDA_STRIP = /[ًٌٍَُِْٰٕٓٔـۛۖۗ۞ۙ۩ۘۜ]/g;
        var ANALYZER_SHADDA_LONG_PRE = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];
        var ANALYZER_SHADDA_SINGLE_PRE = ['و', 'ب', 'ل', 'ف', 'ك'];
        function analyzerShaddaGeminate(orig, recorded, rootIndex) {
          if (!orig || !recorded || !rootIndex || typeof rootIndex.has !== 'function') return null;
          var bare = String(orig).replace(ANALYZER_SHADDA_STRIP, '').replace(/[أإآٱ]/g, 'ا');
          var letters = bare.split('').filter(function (ch) { return ch !== 'ّ'; });
          var rest = bare;
          var i, p;
          for (i = 0; i < ANALYZER_SHADDA_LONG_PRE.length; i++) {
            p = ANALYZER_SHADDA_LONG_PRE[i];
            if (rest.indexOf(p) === 0 && letters.length - p.length >= 2) { rest = rest.slice(p.length); break; }
          }
          if (rest === bare) {
            for (i = 0; i < ANALYZER_SHADDA_SINGLE_PRE.length; i++) {
              p = ANALYZER_SHADDA_SINGLE_PRE[i];
              if (rest.indexOf(p) === 0 && letters.length - p.length >= 2) { rest = rest.slice(p.length); break; }
            }
          }
          var restLetters = rest.split('').filter(function (ch) { return ch !== 'ّ'; });
          if (!restLetters.length || restLetters[0] !== 'ا') return null;
          var shaddaPos = [];
          var lidx = -1;
          for (i = 0; i < rest.length; i++) {
            if (rest.charAt(i) === 'ّ') shaddaPos.push(lidx);
            else lidx++;
          }
          if (!shaddaPos.length) return null;
          var L = restLetters[shaddaPos[shaddaPos.length - 1]];
          if (!L) return null;
          var occ = recorded.split('-').filter(function (x) { return x === L; }).length;
          if (occ >= 2) return null;
          var cand = null;
          if (restLetters.length === 3 && shaddaPos[0] === 2) {
            cand = restLetters[1] + '-' + restLetters[2] + '-' + restLetters[2];
          } else if (restLetters.length === 2 && shaddaPos[0] === 1) {
            cand = 'ا-' + restLetters[1] + '-' + restLetters[1];
          }
          if (!cand || !rootIndex.has(cand)) return null;
          return cand;
        }
        /* قاعدة (ج3) — §40: «ال» + C1C2ّ. الهيكل بعد شيل سابقة
           طويلة واحدة (وال/بال/كال/فال/لل/ال): حرفان بالظبط،
           والشدة على الأخير → المرشَّح C1-C2-C2. الحرّاس:
           الحرف متكرر أصلًا في المسجَّل (occ ≥ 2) → لا تطلق
           (الربّ ← ر-ب-ب محمي)؛ المرشَّح لازم موجود في
           rootIndex؛ بلا «ال» (كنّ/متّ/صلّ) → لا تطلق.
           تعيد الجذر المضعّف بصيغة ك-ت-ب أو null. مطابقة
           حرفية لمنطق محاكاة بوابة §39
           (/tmp/s39-hayy-yamm-sim.mjs، دالة c3override) —
           فأي انحراف عنه يظهر فورًا في بوابة القبول (6 صيغ /
           21 توكنًا). */
        function analyzerAlGeminate(orig, recorded, rootIndex) {
          if (!orig || !recorded || !rootIndex || typeof rootIndex.has !== 'function') return null;
          var bare = String(orig).replace(ANALYZER_SHADDA_STRIP, '').replace(/[أإآٱ]/g, 'ا');
          var letters = bare.split('').filter(function (ch) { return ch !== 'ّ'; });
          var rest = null;
          var i, p;
          for (i = 0; i < ANALYZER_SHADDA_LONG_PRE.length; i++) {
            p = ANALYZER_SHADDA_LONG_PRE[i];
            if (bare.indexOf(p) === 0 && letters.length - p.length >= 2) { rest = bare.slice(p.length); break; }
          }
          if (rest === null) return null;
          var restLetters = rest.split('').filter(function (ch) { return ch !== 'ّ'; });
          if (restLetters.length !== 2) return null;
          var shaddaPos = [];
          var lidx = -1;
          for (i = 0; i < rest.length; i++) {
            if (rest.charAt(i) === 'ّ') shaddaPos.push(lidx);
            else lidx++;
          }
          if (shaddaPos.length !== 1 || shaddaPos[0] !== 1) return null;
          var L = restLetters[1];
          var occ = recorded.split('-').filter(function (x) { return x === L; }).length;
          if (occ >= 2) return null;
          var cand = restLetters[0] + '-' + L + '-' + L;
          if (!rootIndex.has(cand) || cand === recorded) return null;
          return cand;
        }
        /* خريطة الرسم الدقيق (§44): صيغ شاذة مفتاحها الرسم بعد
           شيل الحركات مع إبقاء الشدة وموضعها — فالمكتوبة «قلّ»
           بلا حركات تطابق «قَلَّ» المشكَّلة، وموضع الشدة يفرّق
           بِشَرٍّ (شدة على ر ← «بشرّ») عن بَشِّرِ/بُشِّرَ (شدة
           على ش ← «بشّر»). الخريطة بيانات خالصة (ليست قاعدة):
           هي الباب الذي يدخل منه كل شاذ بعد ذلك بلا قاعدة
           جديدة — يُضاف مدخل بمفتاحه وجذره هنا فقط، والمفتاح
           مأخوذ من data/quran.json حرفًا حرفًا. تُستشار قبل
           الفهرس في analyzerFinishWord وخطّاف مسار (أ) في
           wordPageResolveWord — فالفهرس (بمفتاحه المطبَّع بلا
           شدة ولا حركات) غلط لهذه الصيغ. §46: 11 مدخلًا جديدًا
           (16 مدخلًا) للصيغ بلا جذر — وتُستشار كمان في نقطة
           مبكرة في أول analyzerAnalyzeWord (قبل رجوعات الضمير/
           الحرف ومسار !found) لأن الصيغ دي عمرها ما بتوصل
           لanalyzerFinishWord. قيد مسجل: كُلًّا ×5 بلا جذر —
           مفتاح «كلّا» بيتصادم مع كَلَّا ×33 حرف. */
        /* Phase 7 — Root Expansion Batch B: صيغ خلافية في الحرف
           الضعيف الأخير (المدوّنة بصيغة والمعاجم/القائمة بصيغة
           أخرى) — الكلمة العارية بصيغة الخلاف تهبط على جذرها
           الموجود، ونتيجة قواعدي بصيغة الخلاف تُحوَّل إليه.
           الجدول الكامل بالمصادر في scripts/root-variants.mjs
           وسجلات الخلاف على صفحات الجذور (variants). */
        var ANALYZER_VARIANT_BARE = { 'لقي': 'ل-ق-و', 'بغي': 'ب-غ-و', 'سوي': 'س-و-و', 'رضو': 'ر-ض-ي', 'غني': 'غ-ن-و', 'فري': 'ف-ر-و', 'ندو': 'ن-د-ي', 'نسي': 'ن-س-و', 'قوي': 'ق-و-و', 'عصي': 'ع-ص-و', 'سعي': 'س-ع-و', 'عسي': 'ع-س-و', 'خزي': 'خ-ز-و', 'صلي': 'ص-ل-و', 'ثوي': 'ث-و-و', 'دمو': 'د-م-ي', 'سري': 'س-ر-و', 'بكي': 'ب-ك-و', 'رقي': 'ر-ق-و', 'نصي': 'ن-ص-و', 'عري': 'ع-ر-و', 'حوي': 'ح-و-و', 'شفو': 'ش-ف-ي', 'شوي': 'ش-و-و', 'عيي': 'ع-ي-و', 'غطو': 'غ-ط-ي', 'غلي': 'غ-ل-و', 'قلي': 'ق-ل-و', 'ثبي': 'ث-ب-و', 'ثري': 'ث-ر-و', 'دهي': 'د-ه-و', 'سدي': 'س-د-و', 'قني': 'ق-ن-و', 'كدي': 'ك-د-و', 'لحي': 'ل-ح-و' };
        var ANALYZER_VARIANT_ROOTS = { 'ل-ق-ي': 'ل-ق-و', 'ب-غ-ي': 'ب-غ-و', 'س-و-ي': 'س-و-و', 'ر-ض-و': 'ر-ض-ي', 'غ-ن-ي': 'غ-ن-و', 'ف-ر-ي': 'ف-ر-و', 'ن-د-و': 'ن-د-ي', 'ن-س-ي': 'ن-س-و', 'ق-و-ي': 'ق-و-و', 'ع-ص-ي': 'ع-ص-و', 'س-ع-ي': 'س-ع-و', 'ع-س-ي': 'ع-س-و', 'خ-ز-ي': 'خ-ز-و', 'ص-ل-ي': 'ص-ل-و', 'ث-و-ي': 'ث-و-و', 'د-م-و': 'د-م-ي', 'س-ر-ي': 'س-ر-و', 'ب-ك-ي': 'ب-ك-و', 'ر-ق-ي': 'ر-ق-و', 'ن-ص-ي': 'ن-ص-و', 'ع-ر-ي': 'ع-ر-و', 'ح-و-ي': 'ح-و-و', 'ش-ف-و': 'ش-ف-ي', 'ش-و-ي': 'ش-و-و', 'ع-ي-ي': 'ع-ي-و', 'غ-ط-و': 'غ-ط-ي', 'غ-ل-ي': 'غ-ل-و', 'ق-ل-ي': 'ق-ل-و', 'ث-ب-ي': 'ث-ب-و', 'ث-ر-ي': 'ث-ر-و', 'د-ه-ي': 'د-ه-و', 'س-د-ي': 'س-د-و', 'ق-ن-ي': 'ق-ن-و', 'ك-د-ي': 'ك-د-و', 'ل-ح-ي': 'ل-ح-و' };
        var ANALYZER_SPELLING_MAP = {
          'قلّ': 'ق-ل-ل',
          'يردّ': 'ر-د-د',
          'يدعّ': 'د-ع-ع',
          'بشرّ': 'ش-ر-ر',
          'فصلّ': 'ص-ل-و',
          'همّ': 'ه-م-م',
          'وهمّ': 'ه-م-م',
          'حيّ': 'ح-ي-ي',
          'منّ': 'م-ن-ن',
          'فمنّ': 'م-ن-ن',
          'مننّا': 'م-ن-ن',
          'وكلّا': 'ك-ل-ل',
          'اتحاجّونّي': 'ح-ج-ج',
          'تشاقّون': 'ش-ق-ق',
          'تحاضّون': 'ح-ض-ض',
          'فلنحيينّه': 'ح-ي-ي',
          /* §71 — مفاتيح رسم للستة + آنٍ: مفاتيح عارية بلا توأم حرفي
             + مفاتيح حركات كاملة للصيغتين اللي مفتاحهما المجرَّد
             متصادم — تُستشار مبكرًا قبل فرع الحرف (١)، فلا فهرس-أولًا. */
          'وبكما': 'ب-ك-م',
          'وبكم': 'ب-ك-م',
          'ثمنا': 'ث-م-ن',
          'مننا': 'م-ن-ن',
          'بُكْمٌ': 'ب-ك-م',
          'آنٍ': 'أ-ن-ي',
          'عَلِيٌّ': 'ع-ل-و',
          'كُلًّا': 'ك-ل-ل',
          'لعليّ': 'ع-ل-و',
          'لَمًّا': 'ل-م-م',
          /* §74: المفتاح بالمشكولة وحدها (وَانْهَ ×1) — العارية «وانه»
             أغلب توائمها حرف (37/38) فلا تأخذ جذر الأقلية. */
          'وَانْهَ': 'ن-ه-ي',
          'وكلا': 'أ-ك-ل',
          /* Phase 7 Batch B: «شفاه» (جمع شفة) هاؤها أصلية وجذرها
             ش-ف-ه — بعد ربط ش-ف-و بش-ف-ي صار تجريدها يطابق
             «شفا» في الفهرس فيسحبها لصفحة الشفاء؛ المفتاح يثبّتها. */
          'شفاه': 'ش-ف-ه',
        };
        function analyzerSpellingMapKey(spelling) {
          return String(spelling == null ? '' : spelling)
            .replace(ANALYZER_SHADDA_STRIP, '')
            .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
        }
        function analyzerSpellingMapLookup(orig) {
          if (!orig) return null;
          /* §71 — مفاتيح الحركات الكاملة: المفتاح الكامل (بالحركات)
             يُجرَّب أولًا قبل مفتاح الرسم المجرَّد، فتطابق الصيغة
             المشكَّلة نفسها دون أن تطابق توأمها العاري. */
          if (Object.prototype.hasOwnProperty.call(ANALYZER_SPELLING_MAP, orig)) return ANALYZER_SPELLING_MAP[orig];
          return ANALYZER_SPELLING_MAP[analyzerSpellingMapKey(orig)] || null;
        }
        /* §53 — تركيب «جذر + حرف»: قاعدة واحدة مثل §34 — الصيغ الأربعون
           من بوابة §52 (تركيب حرفي + سوابق/لواحق ضميرية) يقرأها المحلل
           جذرًا خطأً فتُصنَّف حرفًا بلا جذر وبلا وزن. المفتاح هو مفتاح
           خريطة الرسم الدقيق نفسه (شيل الحركات مع إبقاء الشدة وموضعها)
           — فالمكتوبة العارية تُطابِق أيضًا. القيمة [سوابق، نواة الحرف،
           لواحق] للتقسيم العرضي فقط. الجدول مولَّد آليًا من
           s52-root-particle-gate8.json (لا كتابة يدوية لصيغ مشكَّلة):
           مفاتيح متصادمة (فلم/ولمن/فلكم) تحمل القيمة نفسها؛ ولواحق
           gate الناقصة/المبتورة صُححت بالباقي العرضي (فعليها/فعليكم/
           فعليهم/فعليهن/فلهما/فمنهم/لديهم/فلعلك/فمنكم/فمنها/فمنه/لمنكم)؛
           والصيغ الثلاث المضعّفة (منّا/عنّا/ومنّا) لاحقها «نا» اندمجت
           نونُه في الشدة فبقي حقل gate. فَلَهَا وهَيْهَاتَ خارج §53. */
        var ANALYZER_ROOT_PARTICLE_MAP = {
          "الهم": [["أل"], "هم", []],
          "عنّا": [[], "عن", ["نا"]],
          "فسوف": [["ف"], "سوف", []],
          "فعليكم": [["ف"], "علي", ["كم"]],
          "فعليه": [["ف"], "علي", ["ه"]],
          "فعليها": [["ف"], "علي", ["ها"]],
          "فعليهم": [["ف"], "علي", ["هم"]],
          "فعليهنّ": [["ف"], "علي", ["هن"]],
          "فلا": [["ف"], "لا", []],
          "فلعلّك": [["ف"], "لعل", ["ك"]],
          "فلكم": [["ف", "ل"], "كم", []],
          "فلم": [["ف"], "لم", []],
          "فلن": [["ف"], "لن", []],
          "فلهم": [["ف", "ل"], "هم", []],
          "فلهما": [["ف", "ل"], "هم", ["ا"]],
          "فلهنّ": [["ف", "ل"], "هن", []],
          "فلو": [["ف"], "لو", []],
          "فمنكم": [["ف"], "من", ["كم"]],
          "فمنه": [["ف"], "من", ["ه"]],
          "فمنها": [["ف"], "من", ["ها"]],
          "فمنهم": [["ف"], "من", ["هم"]],
          "فهل": [["ف"], "هل", []],
          "فهو": [["ف"], "هو", []],
          "فهي": [["ف"], "هي", []],
          "لديه": [["ل"], "دي", ["ه"]],
          "لديهم": [["ل"], "دي", ["هم"]],
          "لسوف": [["ل"], "سوف", []],
          "لفي": [["ل"], "في", []],
          "لمنكم": [["ل"], "من", ["كم"]],
          "لنحن": [["ل"], "نحن", []],
          "لهي": [["ل"], "هي", []],
          "منّا": [[], "من", ["نا"]],
          "هيه": [[], "هي", ["ه"]],
          "وبمن": [["و", "ب"], "من", []],
          "ولمن": [["و", "ل"], "من", []],
          "ومنّا": [["و"], "من", ["نا"]],
          "عنا": [[], "عن", ["نا"]],
          "فلعلك": [["ف"], "لعل", ["ك"]],
          "فلهن": [["ف", "ل"], "هن", []],
          "ومنا": [["و"], "من", ["نا"]],
          "فعليهن": [["ف"], "علي", ["هن"]],
          /* §71 (ب) — عائلة واني: الصيغتان ← حرف. */
          "فانّي": [["ف"],"اني",[]],
          "فاني": [["ف"],"اني",[]],
        };
        function analyzerRootParticleLookup(orig) {
          if (!orig) return null;
          var key = analyzerSpellingMapKey(orig);
          var e = ANALYZER_ROOT_PARTICLE_MAP[key];
          if (!e) {
            var keyNoShadda = key.replace(/ّ/g, '');
            if (keyNoShadda !== key) e = ANALYZER_ROOT_PARTICLE_MAP[keyNoShadda];
          }
          if (!e) return null;
          if (key === 'منّا') {
            /* مِنَّا (كسرة) تركيب حرفي؛ مَنًّا (فتحة) كلمة جذرية
               م-ن-ن — الفرز بالحركة الأولى بعد الميم (بعد إزالة
               الشدة لثبات موضعها). بلا حركة (مكتوبة عارية «منّا»/
               «منا») لا نطابق — يبقى سلوك الفهرس كما هو. */
            var noShadda = String(orig).replace(/ّ/g, '');
            if (noShadda.indexOf('مِ') === -1) return null;
          }
          return { prefixes: e[0].slice(), stem: e[1], suffixes: e[2].slice() };
        }
        function analyzerRuleBased(word, rootIndex, bareWord) {
          var w = analyzerNormalize(word);
          if (!w || w.length < 3) return null;
          if (analyzerIsParticle(w) || analyzerIsPronoun(w)) return null;
          if (!rootIndex) return null;
          var combos = analyzerStripCombos(w);
          /* الحلقة الخارجية هي التركيبات (لا الأوزان): التركيبة
             الأبسط (بلا سابقة، بأقل تجريد) تُجرَّب على كل الأوزان
             قبل أي تركيبة أشد تجريدًا. فالأوزان-خارجيًا كان يسمح
             لوزن طويل مع تجريد سيئ أن يفوز — «كتبتا» كانت تطابق
             «تفعّل» بتجريد كاف الجذر (ب-ت-أ) قبل أن يُجرَّب وزن
             «فعل» بتجريد اللواحق ت+ا (ك-ت-ب). وبهذا الترتيب تبقى
             فخاخ «استأذن» (استفعال بلا تجريد) و«تبني» (تفعل
             بلا تجريد) سالمة لأنها تطابق في أول تركيبة أصلًا. */
          for (var ci = 0; ci < combos.length; ci++) {
            for (var wi = 0; wi < ANALYZER_WEIGHTS.length; wi++) {
              var weightName = ANALYZER_WEIGHTS[wi];
              if (weightName === 'مفتعل' && combos[ci].suffixes.length) continue;
              /* للمطابقة يُجرَّد الاسم من الوصف بين قوسين
                 («يفعل (مضارع)» → «يفعل»)، أما الاسم الكامل
                 فيبقى كما هو للنوع والعرض — فبدون هذا التجريد
                 كان وزن «يفعل (مضارع)» ميتًا لا يطابق شيئًا
                 (كان «يفعّل» المحذوف هو من يطابق عنه). */
              var weight = analyzerNormalize(weightName.replace(/ \(.*\)$/, ''));
              /* التخطّي لأوزان المصدر الأربعة فقط (انظر
                 analyzerMatchWeight). */
              var allowSkip = weight === 'استفعال' || weight === 'افتعال' ||
                weight === 'انفعال' || weight === 'افعال';
              var caps = analyzerMatchWeight(combos[ci].rest, weight, allowSkip);
              if (!caps) continue;
              var recorded = rootIndex.lookup(caps);
              if (!recorded) continue;
              /* قاعدة «اة»: الكلمة المنتهية بـ«اة» (تاء مربوطة —
                 تُفحَص على الصيغة العارية bareWord حيث تُحفَظ
                 الـة، لا على المطبَّعة حيث تنهار ة/ه إلى هاء
                 فتلتبس «صلاة» بـ«شفاه») يخرج جذرها المفضَّل
                 (و ثم ي ثم أ) مسجلًا — عرضًا ورابطًا معًا — بدل
                 حرف الكلمة الأخير؛ فإن لم يوجد أي متغير مسجل
                 يُترَك السلوك الحالي. */
              if (bareWord && bareWord.length >= 2 && bareWord.slice(-2) === 'اة') {
                var pref = analyzerAtePreferredRoot(caps, rootIndex);
                if (pref) {
                  return { display: pref, recorded: pref, weight: weightName, combo: combos[ci], prefFired: true };
                }
              }
              return { display: analyzerDisplayRoot(caps, recorded), recorded: recorded, weight: weightName, combo: combos[ci], prefFired: false };
            }
          }
          return null;
        }
        /* ——— المطابِق الصارم للوزن (للعرض) ——— */
        /* نسخة مضمّنة من قواعد scripts/strict-weights.mjs (المصدر
           الوحيد لقواعد الأوزان الصارمة) — نفس القواعد حرفيًا:
           (١) عدد حروف الكلمة = عدد حروف الوزن بالظبط؛ (٢)
           الشدة تُحسب حرفين؛ (٣) كل حرف ثابت في الوزن لازم يقع
           في مكانه بالظبط؛ (٤) مفيش تخطّي حروف خالص؛ (٥) حروف
           العلة (ا و ي) ممكن تتبادل في مكانها في الوزن بس؛ (٦)
           الهمزات حرف واحد في خانة الجذر، وممنوع تتشال أو
           تتحوّل لحرف علة. الأسبقية: الأطول أولًا، ثم الأكثر
           حروفًا ثابتة، ثم الأكثر مطابقةً حرفيةً، ثم ترتيب
           الجدول. إضافات المحلل فقط (ليست في الجدول الصارم
           لأنها صيغ مصرَّفة لا ألفاظ معجمية، أو رباعية):
           مضارعات استفعل/افتعل/تفعّل/تفاعل/انفعل (يستفعل،
           يفتعل، يتفعّل، يتفاعل، ينفعل) + فعلل/تفعلل للجذور
           الرباعية. خانات الجذر تُحسب موضعيًا (الخانة رقم n
           ← حرف الجذر رقم n) فتستوعب الرباعي (فعلل: ف/ع/ل/ل ←
           حروف الجذر الأربعة) — وهي مطابقة لقاعدة الجدول
           الصارم في الثلاثي (ف/ع/ل ← 0/1/2). */
        var ANALYZER_STRICT_WEIGHTS = [
          'فعل', 'فعّل', 'فاعل',
          'يفعل (مضارع)', 'يفعّل', 'يفاعل',
          'أفعل', 'تفعّل', 'تفاعل', 'انفعل', 'افتعل', 'استفعل', 'مستفعل',
          'فاعلة', 'فاعلون', 'فاعلين', 'مفعول', 'مفعولة', 'مفعّل', 'فعيل', 'فعال',
          'فعالة', 'فعّال', 'فعول', 'مفعال', 'مفعل', 'مفعلة', 'أفعال', 'فعلان',
          'فواعل', 'فعائل', 'مفاعيل', 'أفاعل', 'مفاعل', 'مفاعلة',
          'استفعال', 'افتعال', 'تفعيل', 'انفعال', 'أفعلاء', 'تفعل', 'فعلة', 'متفاعل', 'متفعّل', 'مفتعل', 'منفعل',
          'يستفعل', 'يفتعل', 'يتفعّل', 'يتفاعل', 'ينفعل', 'فعلل', 'تفعلل'
        ];
        var ANALYZER_VOWELS = ['ا', 'و', 'ي'];
        var ANALYZER_HAMZAS = ['أ', 'إ', 'آ', 'ؤ', 'ئ', 'ء'];
        var ANALYZER_SHADDA = 'ّ';
        function analyzerWeightSkeleton(name) {
          var s = String(name || '');
          var i = s.indexOf(' (');
          return i === -1 ? s : s.slice(0, i);
        }
        /* توسيع الوزن: الشدة تكرّر الحرف الذي قبلها — مع رقم
           خانة الجذر لكل خانة: الحرف المكرَّر بالشدة هو نفس
           حرف الجذر (فعّل: ع الثانية = ع الأولى)، أما حرفا
           «ل» في «فعلل» فحرفا جذر مختلفان (الثالث والرابع).
           بلا هذا التمييز يطابق «فعّل» كلمة «دحرج» (رباعي)
           خطأً، ويفشل «مفعّل» في «مدرّس». */
        function analyzerExpandWeight(weight) {
          var out = [];
          var rootIdx = 0;
          var chars = weight.split('');
          for (var i = 0; i < chars.length; i++) {
            if (chars[i] === ANALYZER_SHADDA) {
              if (out.length === 0) return null;
              var prev = out[out.length - 1];
              out.push({ ch: prev.ch, rootIdx: prev.rootIdx });
            } else if (chars[i] === 'ف' || chars[i] === 'ع' || chars[i] === 'ل') {
              out.push({ ch: chars[i], rootIdx: rootIdx });
              rootIdx++;
            } else {
              out.push({ ch: chars[i], rootIdx: null });
            }
          }
          return out;
        }
        /* توسيع الكلمة: كل حرف مشدّد (حسب doubled) يتكرر. */
        function analyzerExpandWord(letters, doubled) {
          var set = {};
          (doubled || []).forEach(function (d) { set[d] = true; });
          var out = [];
          letters.forEach(function (ch, idx) {
            out.push(ch);
            if (set[idx]) out.push(ch);
          });
          return out;
        }
        function analyzerIsVowel(c) { return ANALYZER_VOWELS.indexOf(c) !== -1; }
        function analyzerIsHamza(c) { return ANALYZER_HAMZAS.indexOf(c) !== -1; }
        function analyzerRootSlotMatches(wordLetter, rootLetter) {
          if (wordLetter === rootLetter) return true;
          if (analyzerIsVowel(wordLetter) && analyzerIsVowel(rootLetter)) return true;
          if (analyzerIsHamza(wordLetter) && analyzerIsHamza(rootLetter)) return true;
          if (analyzerIsHamza(wordLetter) && analyzerIsVowel(rootLetter)) return true;
          return false;
        }
        function analyzerFixedSlotMatches(wordLetter, weightLetter) {
          /* الخانة الثابتة: مطابقة حرفية بالظبط — إلا همزة الوزن
             الثابتة (أ في أفعل/أفعال/أفعلاء/أفاعل) فتقبل ألف
             المستخدم المكتوبة بلا همزة (ا) — فالمستخدم يكتب
             «ازواج» بألف والوزن «أفعال» بهمزة، وهما الصيغة
             نفسها. هذا تكييف للمحلل (إدخال مستخدم) لا تغيير
             لقواعد المطابِق الصارم على الألفاظ المخزَّنة. */
          if (wordLetter === weightLetter) return true;
          if ((weightLetter === 'أ' || weightLetter === 'إ') &&
              (wordLetter === 'ا' || wordLetter === 'أ' || wordLetter === 'إ' || wordLetter === 'آ')) return true;
          return false;
        }
        /* مطابقة وزن واحد موسَّع على كلمة موسَّعة وجذر مسجَّل.
           خانة الجذر تُطابَق برقمها (rootIdx) لا بموضعها:
           الحرف المشدَّد في الوزن يطابق حرف الجذر نفسه مرتين.
           تعيد {exact} عند المطابقة الكاملة أو null. */
        function analyzerMatchWeightStrict(expandedWord, expandedWeight, rootLetters) {
          if (expandedWord.length !== expandedWeight.length) return null;
          var exact = 0;
          for (var i = 0; i < expandedWeight.length; i++) {
            var slot = expandedWeight[i];
            var wc = expandedWord[i];
            if (slot.rootIdx !== null) {
              var rl = rootLetters[slot.rootIdx];
              if (rl === undefined) return null;
              if (!analyzerRootSlotMatches(wc, rl)) return null;
              if (wc === rl) exact++;
            } else {
              if (!analyzerFixedSlotMatches(wc, slot.ch)) return null;
              if (wc === slot.ch) exact++;
            }
          }
          return { exact: exact };
        }
        /* الوزن الصارم لجذع (بلا تشكيل، والهمزات محفوظة) + جذر
           مسجَّل + مواضع الشدة — أو null. الأسبقية: الأطول، ثم
           الأكثر ثوابت، ثم الأكثر مطابقة حرفية، ثم ترتيب الجدول. */
        function analyzerStrictWeight(bareStem, doubled, recordedHyph) {
          var wordLetters = String(bareStem || '').split('');
          var rootLetters = String(recordedHyph || '').split('-').filter(function (x) { return !!x; });
          if (wordLetters.length < 2 || rootLetters.length < 3) return null;
          var expandedWord = analyzerExpandWord(wordLetters, doubled);
          var best = null;
          ANALYZER_STRICT_WEIGHTS.forEach(function (weightName, index) {
            var expandedWeight = analyzerExpandWeight(analyzerWeightSkeleton(weightName));
            if (!expandedWeight) return;
            var fixed = 0;
            expandedWeight.forEach(function (slot) {
              if (slot.rootIdx === null) fixed++;
            });
            var m = analyzerMatchWeightStrict(expandedWord, expandedWeight, rootLetters);
            if (!m) return;
            var cand = { weight: weightName, len: expandedWeight.length, fixed: fixed, exact: m.exact, index: index };
            if (!best
              || cand.len > best.len
              || (cand.len === best.len && cand.fixed > best.fixed)
              || (cand.len === best.len && cand.fixed === best.fixed && cand.exact > best.exact)
              || (cand.len === best.len && cand.fixed === best.fixed && cand.exact === best.exact && cand.index < best.index)) {
              best = cand;
            }
          });
          return best ? best.weight : null;
        }
        /* الصيغة العارية للكلمة: تُشال الحركات والتنوين والسكون
           والمدّة والتطويل وعلامات الوقف، وتُحفَظ الشدة كمواضع
           تضعيف، والألف الخنجرية (ٰ) تُعامَل حرف ألف (هي ألف
           الوزن في نحو «رَحْمَٰن» = فعلان)، وألف الوصل (ٱ) ألف.
           الهمزات (أ إ آ ؤ ئ ء) والـة والـى محفوظة كما هي — بلا
           تطبيع — لأن المطابِق الصارم يحتاجها. شدة الحرف الأول
           تُتجاهل (إدغام من الكلمة السابقة في رسم المصحف، وليست
           تضعيفًا صرفيًا). تعيد {bare, doubled}. */
        function analyzerBare(word) {
          var strip = { 'ً': 1, 'ٌ': 1, 'ٍ': 1, 'َ': 1, 'ُ': 1, 'ِ': 1, 'ْ': 1, 'ٓ': 1, 'ـ': 1,
            'ۖ': 1, 'ۗ': 1, 'ۘ': 1, 'ۙ': 1, 'ۚ': 1, 'ۛ': 1, 'ۜ': 1, '۝': 1, '۞': 1 };
          var letters = [];
          var doubled = [];
          var chars = String(word || '').split('');
          for (var i = 0; i < chars.length; i++) {
            var ch = chars[i];
            if (ch === 'ٰ' || ch === 'ٱ') { letters.push('ا'); continue; }
            if (strip[ch]) continue;
            if (ch === ANALYZER_SHADDA) {
              if (letters.length > 1) doubled.push(letters.length - 1);
              continue;
            }
            letters.push(ch);
          }
          return { bare: letters.join(''), doubled: doubled };
        }
        /* توسيع الألف الممدودة (آ) في الصيغة العارية للمطابِق
           الصارم: آ حرفان (همزة + ألف) لا حرف واحد — فـ«قرآن»
           (4 حروف) لا تطابق «فعلان» (5) إلا بتوسيعها إلى
           «قرءان». الترتيب الغالب: همزة ثم ألف (قرءان، آية)؛
           أما آ أول الكلمة فقد تكون ألف الوزن ثم الهمزة (آمن ←
           أفعل: ا + ء). فيُجرَّب التوسيعان ويُؤخذ أفضل وزن
           مطابق. تعيد قائمة [{letters, doubled}] (1–2). */
        function analyzerExpandBare(bare, doubled) {
          var chars = String(bare || '').split('');
          var maddaAt = [];
          chars.forEach(function (ch, i) { if (ch === 'آ') maddaAt.push(i); });
          if (!maddaAt.length) return [{ letters: chars, doubled: doubled || [] }];
          function expand(firstMaddaAsPrefix) {
            var out = [];
            var outDoubled = [];
            var dset = {};
            (doubled || []).forEach(function (d) { dset[d] = true; });
            chars.forEach(function (ch, i) {
              if (ch === 'آ') {
                if (i === 0 && firstMaddaAsPrefix) { out.push('ا'); out.push('ء'); }
                else { out.push('ء'); out.push('ا'); }
              } else {
                if (dset[i]) outDoubled.push(out.length);
                out.push(ch);
              }
            });
            return { letters: out, doubled: outDoubled };
          }
          var variants = [expand(false)];
          if (chars[0] === 'آ') variants.push(expand(true));
          return variants;
        }
        /* الوزن الصارم مع توسيع آ: يجرّب كل توسيع ويأخذ أفضل وزن
           بالأسبقية نفسها. */
        function analyzerStrictWeightBare(bare, doubled, recordedHyph) {
          var variants = analyzerExpandBare(bare, doubled);
          var best = null;
          variants.forEach(function (v) {
            var w = analyzerStrictWeight(v.letters.join(''), v.doubled, recordedHyph);
            if (w) {
              var skel = analyzerWeightSkeleton(w);
              var exp = analyzerExpandWeight(skel) || [];
              var fixed = 0;
              exp.forEach(function (slot) { if (slot.rootIdx === null) fixed++; });
              var cand = { weight: w, len: exp.length, fixed: fixed, index: ANALYZER_STRICT_WEIGHTS.indexOf(w) };
              if (!best || cand.len > best.len
                || (cand.len === best.len && cand.fixed > best.fixed)
                || (cand.len === best.len && cand.fixed === best.fixed && cand.index < best.index)) {
                best = cand;
              }
            }
          });
          return best ? best.weight : null;
        }
        /* ——— معجم المشتقات (النوع والوزن) ——— */
        /* البحث في data/analyzer-lemmas.json (مفتاح مطبَّع ←
           [[النوع، الوزن، الجذر]…]) عن جذع مطبَّع لجذر مسجَّل:
           (١) مطابقة مباشرة؛ (٢) الهمزة ← ألف (قرءان ← قران —
           لأن مفاتيح المعجم مطبَّعة والهمزة فيه تظهر ألفًا إلا
           حيث كانت أصلية)؛ (٣) تاء أخيرة ← هاء (رحمت ←
           رحمة)؛ (٤) إدخال ألف في كل موضع (رحمن ← رحمان —
           الصيغ المختصَرة بلا ألف خنجرية)، مع فلترة بالجذر.
           تعيد السجلات المطابقة للجذر أو null. */
        function analyzerLookupLemma(normStem, recordedHyph, lemmaMap) {
          if (!lemmaMap || !lemmaMap.keys) return null;
          function byRoot(recs) {
            if (!recs) return null;
            var out = recs.filter(function (r) { return r[2] === recordedHyph; });
            return out.length ? out : null;
          }
          var hit = byRoot(lemmaMap.keys[normStem]);
          if (hit) return hit;
          if (normStem.indexOf('ء') !== -1) {
            hit = byRoot(lemmaMap.keys[normStem.replace(/ء/g, 'ا')]);
            if (hit) return hit;
          }
          if (normStem.length >= 2 && normStem.charAt(normStem.length - 1) === 'ت') {
            hit = byRoot(lemmaMap.keys[normStem.slice(0, -1) + 'ه']);
            if (hit) return hit;
          }
          for (var i = 0; i <= normStem.length; i++) {
            var cand = normStem.slice(0, i) + 'ا' + normStem.slice(i);
            hit = byRoot(lemmaMap.keys[cand]);
            if (hit) return hit;
          }
          return null;
        }
        /* النوع من صيغة النوع في المشتقات: «فعل» و«IMPN» (أمر)
           فعل؛ «اسم»/«صفة»/«علم»/«مكان»/N/PN/LOC/ADJ/T/INTG
           اسم؛ والجمع بينهما (فعل · اسم) يعطي النوعين معًا. */
        function analyzerPosToTypes(pos) {
          var tokens = String(pos || '').split(/[·\/\s]+/).filter(function (x) { return !!x; })
            .map(function (t) { return t.charAt(0) === 'و' && t.length > 1 ? t.slice(1) : t; });
          var verb = false;
          var noun = false;
          tokens.forEach(function (t) {
            if (t === 'فعل' || t === 'IMPN') verb = true;
            if (t === 'اسم' || t === 'صفة' || t === 'علم' || t === 'مكان' ||
                t === 'N' || t === 'PN' || t === 'LOC' || t === 'ADJ' || t === 'T' || t === 'INTG') noun = true;
          });
          if (verb && noun) return ['فعل', 'اسم'];
          if (verb) return ['فعل'];
          if (noun) return ['اسم'];
          return [];
        }
        /* النوع من الوزن (عند غياب لفظ معجمي): أوزان الفعل فعل،
           وأوزان الاسم اسم، و«فعل»/«أفعل»/«فعلل» محتملة الوجهين
           (كتبَ/كُتُب، أكرمَ/أكبر، دحرجَ/جعفر). */
        var ANALYZER_VERB_WEIGHTS = ['يفعل (مضارع)', 'يفعّل', 'يفاعل', 'استفعل', 'افتعل', 'تفعّل',
          'تفاعل', 'انفعل', 'فعّل', 'تفعل', 'تفعلل', 'يستفعل', 'يفتعل', 'يتفعّل', 'يتفاعل', 'ينفعل'];
        var ANALYZER_NOUN_WEIGHTS = ['فاعل', 'فاعلة', 'فاعلون', 'فاعلين', 'مفعول', 'مفعولة', 'مفعّل',
          'فعيل', 'فعال', 'فعالة', 'فعّال', 'فعول', 'مفعال', 'مفعل', 'مفعلة', 'أفعال', 'فعلان',
          'فواعل', 'فعائل', 'مفاعيل', 'أفاعل', 'مفاعل', 'مفاعلة', 'استفعال', 'افتعال', 'تفعيل',
          'انفعال', 'أفعلاء', 'مستفعل', 'فعلة', 'متفاعل', 'متفعّل', 'مفتعل', 'منفعل'];
        function analyzerWeightToTypes(weight) {
          if (!weight) return [];
          if (weight === 'فعل' || weight === 'أفعل' || weight === 'فعلل') return ['فعل', 'اسم'];
          if (ANALYZER_VERB_WEIGHTS.indexOf(weight) !== -1) return ['فعل'];
          if (ANALYZER_NOUN_WEIGHTS.indexOf(weight) !== -1) return ['اسم'];
          return [];
        }
        /* ——— الإنقاذ بالألفاظ ——— */
        /* قبل رفض لفظ على أنه حرف (أو ضمير بلا جذر)، يُفحَص في
           خريطة الألفاظ: إن وُجد ككلمة حقيقية حُلِّل كلمةً (جذر
           ووزن ونوع) مع إظهار «ممكن تكون حرف» كاحتمال ثانٍ.
           الضوابط (موثَّقة في تقرير مرحلة «الإنقاذ بالألفاظ»):
           (أ) الكلمة نفسها ضمير منفصل (هم، هن، هو…) لا تُنقَذ
           أبدًا — الضمير بلا جذر بقرار سابق موثَّق.
           (ب) الصيغة الحرفية العارية (أساس حرفي أو مركّب بعد واو
           عطف اختيارية: من، على، هذا، ذلك، إلى، كلا، أفمن…)
           لا تُنقَذ بتجريدها — لأن تجريدها يفكّك حرفًا لا كلمة؛
           الاستثناء الوحيد: واو + أساس أوّل حرفه مشدَّد (وَفَّىٰ:
           و + في والفاء مشدَّدة — فعل فعّل لا حرف)، لأن الشدة
           هنا تميّز الفعل عن الحرف (وَفِي بلا شدة تبقى حرفًا).
           (ج) مطابقة الذهب: جذر اللفظ المعجمي يجب أن يساوي جذر
           الكلمة نفسها في فهرس الكلمات؛ فغياب الذهب (لي، ذلك،
           إلى، وفيها…) أو اختلافه (وكلا: ك-ل-ل مقابل و-ك-ل)
           يمنع الإنقاذ.
           (د) تجريد لاحقة ضمير يُقبل فقط إن كان الجذع المتبقي
           ليس أساسًا يأخذ ضميرًا (قائمة ANALYZER_PRONOUN_TAKING_BASES)
           ولا ضميرًا — فـ«منها» و«عليها» و«فيهم» حروف لا كلمات.
           (هـ) تجريد ألف التنوين يُقبل فقط إن حمل الأصل تنوينًا
           فعلًا (ثَمَنًا ← ثمن)؛ فـ«لنا» و«وكلا» بلا تنوين فلا
           تُجرَّد ألفهما.
           تعيد {stemNorm, prefixes, suffixes, root} أو null.
           بلا خريطة ألفاظ لا إنقاذ (السلوك القديم) — فمسارا
           البحث بالجملة والبحث بالكلمة (بلا خريطة) لا يتغيران. */
        function analyzerLemmaRescue(orig, norm, bareWord, bareDoubled, wordIndex, lemmaMap) {
          if (!lemmaMap || !lemmaMap.keys) return null;
          /* (أ) ضمير منفصل كما هو — بلا جذر */
          if (ANALYZER_PRONOUNS.indexOf(norm) !== -1) return null;
          function lemmaRecs(key) { return lemmaMap.keys[key] || null; }
          /* جذر الذهب للكلمة نفسها (أو null إن غاب أو خالف اللفظ) */
          function goldRoot(recs) {
            var gold = analyzerDirectWithHamza(norm, wordIndex);
            if (!gold) return null;
            for (var i = 0; i < recs.length; i++) {
              if (recs[i][2] === gold) return gold;
            }
            return null;
          }
          /* (ب) صيغة حرفية عارية */
          var w = norm;
          if (w.charAt(0) === 'و') w = w.slice(1);
          if (ANALYZER_PARTICLE_BASES.indexOf(w) !== -1 ||
              ANALYZER_PARTICLE_COMPOUNDS.indexOf(w) !== -1) {
            /* الاستثناء: واو + أساس أوّل حرفه مشدَّد (وَفَّىٰ) */
            if (norm.charAt(0) === 'و' && bareDoubled.indexOf(1) !== -1) {
              var recs0 = lemmaRecs(norm);
              if (recs0) {
                var gr0 = goldRoot(recs0);
                if (gr0) return { stemNorm: norm, prefixes: [], suffixes: [], root: gr0 };
              }
            }
            return null;
          }
          /* (١) الكلمة كلها في الخريطة */
          var recs = lemmaRecs(norm);
          if (recs) {
            var gr = goldRoot(recs);
            if (gr) return { stemNorm: norm, prefixes: [], suffixes: [], root: gr };
          }
          /* (٢) تجريد واو عطف */
          if (norm.charAt(0) === 'و') {
            var s2 = norm.slice(1);
            var recs2 = lemmaRecs(s2);
            if (recs2 && ANALYZER_PARTICLE_BASES.indexOf(s2) === -1 &&
                ANALYZER_PARTICLE_COMPOUNDS.indexOf(s2) === -1 &&
                ANALYZER_PRONOUNS.indexOf(s2) === -1) {
              var gr2 = goldRoot(recs2);
              if (gr2) return { stemNorm: s2, prefixes: ['و'], suffixes: [], root: gr2 };
            }
          }
          /* (٣) تجريد ألف التنوين — بشرط تنوين فعلي في الأصل */
          if (norm.length >= 3 && norm.charAt(norm.length - 1) === 'ا' &&
              /[ًٌٍ]/.test(orig || '')) {
            var s3 = norm.slice(0, -1);
            var recs3 = lemmaRecs(s3);
            if (recs3 && ANALYZER_PRONOUN_TAKING_BASES.indexOf(s3) === -1) {
              var gr3 = goldRoot(recs3);
              if (gr3) return { stemNorm: s3, prefixes: [], suffixes: ['ا'], root: gr3 };
            }
          }
          /* (٤) تجريد لاحقة ضمير (الأطول أولًا) بعد واو اختيارية */
          var starts = [''];
          if (norm.charAt(0) === 'و') starts.push('و');
          for (var si = 0; si < starts.length; si++) {
            var pre = starts[si];
            var ww = pre ? norm.slice(1) : norm;
            for (var i = 0; i < ANALYZER_PRONOUN_SUFFIXES.length; i++) {
              var sfx = ANALYZER_PRONOUN_SUFFIXES[i];
              if (ww.length > sfx.length && ww.slice(-sfx.length) === sfx) {
                var stem = ww.slice(0, -sfx.length);
                var recs4 = lemmaRecs(stem);
                if (recs4 && ANALYZER_PRONOUN_TAKING_BASES.indexOf(stem) === -1 &&
                    ANALYZER_PRONOUNS.indexOf(stem) === -1) {
                  var gr4 = goldRoot(recs4);
                  if (gr4) return { stemNorm: stem, prefixes: pre ? [pre] : [], suffixes: [sfx], root: gr4 };
                }
              }
            }
          }
          return null;
        }
        /* إتمام تحليل كلمة أُنقذت بالألفاظ: التقطيع من مرشَّح
           الإنقاذ نفسه (عبر مسار 'rescue' في analyzerFinishWord)،
           مع وسم maybeParticle ليُعرض «ممكن تكون حرف» في البطاقة. */
        function analyzerApplyRescue(orig, norm, bareWord, bareDoubled, r, lemmaMap, rootIndex) {
          var preLen = 0;
          var sufLen = 0;
          r.prefixes.forEach(function (p) { preLen += p.length; });
          r.suffixes.forEach(function (s) { sufLen += s.length; });
          var stripPath = { preLen: preLen, sufLen: sufLen, prefixes: r.prefixes,
            suffixes: r.suffixes, remainder: r.stemNorm };
          var a = analyzerFinishWord(orig, norm, bareWord, bareDoubled, r.root, r.root, 'rescue',
            stripPath, false, null, lemmaMap, null, rootIndex);
          a.maybeParticle = true;
          return a;
        }
        /* لفظ معجمي مسجل قبل التجريد: الكلمة نفسها أو بعد سابقة/لاحقة
           واحدة في خريطة الألفاظ بجذر واحد لا لبس فيه — فيتقدم على
           تجريد يسرق حروف الجذر («سلام» س+ل+ام ← أ-م-م). الأطول
           (الأقل تجريدًا) أولًا؛ مفتاح متعدد الجذور يوقف البحث. */
        function analyzerLemmaLight(norm, lemmaMap, bareWord, bareDoubled) {
          if (!lemmaMap || !lemmaMap.keys || (bareDoubled && bareDoubled.length)) return null;
          var cand = {}; cand[norm] = ['', ''];
          var PRES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل', 'ك', 'س'];
          for (var round = 0; round < 2; round++) {
            Object.keys(cand).forEach(function (k) {
              PRES.forEach(function (p) {
                if (k.indexOf(p) === 0 && k.length > p.length + 2 && !cand[k.slice(p.length)])
                  cand[k.slice(p.length)] = [cand[k][0] + p, cand[k][1]];
              });
            });
          }
          Object.keys(cand).forEach(function (k) {
            var v = cand[k];
            ['ات', 'ون', 'ين', 'ان', 'ها', 'هم', 'هن', 'كم', 'كن', 'نا', 'ني', 'وا', 'تم', 'تن', 'ي', 'ك', 'ه', 'ا'].forEach(function (suf) {
              if (k.length > suf.length + 2 && k.slice(-suf.length) === suf && !cand[k.slice(0, -suf.length)])
                cand[k.slice(0, -suf.length)] = [v[0], suf + v[1]];
            });
          });
          /* بلا سابقة أولًا («فاعلون» فاعل لا اعلون)، ثم الأطول. */
          var keys = Object.keys(cand).sort(function (a, b) {
            return (cand[a][0] ? 1 : 0) - (cand[b][0] ? 1 : 0) ||
              cand[a][0].length - cand[b][0].length || b.length - a.length;
          });
          for (var i = 0; i < keys.length; i++) {
            var recs = lemmaMap.keys[keys[i]];
            if (!recs) continue;
            var roots = [];
            recs.forEach(function (r) { if (roots.indexOf(r[2]) === -1) roots.push(r[2]); });
            if (roots.length !== 1) return null;
            var suf = cand[keys[i]][1];
            /* «تبيعون» فعل لا اسم «تبيع» ت-ب-ع. */
            if ((suf === 'ون' || suf === 'ين') && 'تينأ'.indexOf(keys[i].charAt(0)) !== -1 &&
                !recs.some(function (r) { return String(r[0]).indexOf('فعل') !== -1; })) continue;
            /* جذع قصير مع لاحقة/سابقتين: «أذلك» لا اذل+ك،
               «سلاسل» لا اسل، «ببابل» لا ابل — التجريد/القاعدة أولى. */
            if ((suf || cand[keys[i]][0].length >= 2) && keys[i].length < 4 &&
                !(['وا', 'ون', 'ين', 'نا', 'تم', 'تن'].indexOf(suf) !== -1 &&
                  'تينأ'.indexOf(keys[i].charAt(0)) === -1 &&
                  recs.some(function (r) { return String(r[0]).indexOf('فعل') !== -1; }))) continue;
            /* همزة الرسم تحسم المتجانسات: «الأنهار» لا انهار ه-و-ر،
               «آثار» لا أثار ث-و-ر، «أيمان» (قسم) لا إيمان أ-م-ن. */
            var bareStem = bareWord ? bareWord.slice(cand[keys[i]][0].length) : '';
            if (bareStem.indexOf('آ') === 0 && keys[i].charAt(0) === 'ا') continue;
            if (bareStem.indexOf('أي') === 0 && keys[i].indexOf('اي') === 0) continue;
            if (bareStem.indexOf('أ') === 0 && recs.some(function (r) {
              return ['انفعل', 'افتعل', 'استفعل'].indexOf(r[1]) !== -1; })) continue;
            return { root: roots[0], key: keys[i], pre: cand[keys[i]][0], suf: suf };
          }
          return null;
        }
        /* ——— تحليل كلمة واحدة كاملًا ——— */
        /* تعيد تحليلًا واحدًا:
           {orig, norm, kind, root, recorded, weight, types, certain,
            via, segmentation, forwardWeight}
           kind: 'root' (لها جذر) أو 'particle' (حرف بلا جذر) أو
           'unknown' (بلا جذر ولا حرف). root الجذر المعروض، وrecorded
           الجذر المسجل للرابط، وweight الوزن المعروض (الصارم أولًا،
           ثم نمط اللفظ المعجمي، ثم — للرباعي فقط — الوزن الأمامي،
           وإلا null أي «مش متأكد»)، وtypes قائمة الأنواع (['فعل']،
           ['اسم']، ['فعل','اسم']، ['حرف']، أو [] أي «مش متأكد»)،
           وcertain صحيحة إذا عُرف الوزن والنوع معًا، وvia مسار
           الوصول ('index'/'strip'/'rule'/'rescue'/'particle'/'pronoun')،
           وmaybeParticle صحيحة للكلمة المُنقَذة بالألفاظ (يُعرض
           «ممكن تكون حرف» كاحتمال ثانٍ)،
           وsegmentation {prefixes, stem, suffixes} بالصيغة العارية
           (بلا تشكيل، والهمزات محفوظة)، وforwardWeight الوزن
           الأمامي (لإيجاد الجذر فقط — لا يُعرض إلا للرباعي). */
        /* قاعدة «اة» على الجذع: للكلمة المنتهية بـ«اة»، يُجرَّد
           سوابقها (من ANALYZER_RULE_PREFIXES، الأطول أولًا) ثم
           يُحلَّل الجذع قواعديًا. تعيد {stem, stemBare,
           outerPrefixes, rb} أو null إن لم يعطِ الجذع جذرًا.
           rb.prefFired صحيحة إن كان جذر الجذع من تفضيل «اة»
           (و ثم ي ثم أ) لا من الجذر المسجل المباشر. */
        function analyzerAteStem(norm, bareWord, rootIndex) {
          var stem = norm;
          var stemBare = bareWord;
          var outer = [];
          var strippedAny = true;
          while (strippedAny) {
            strippedAny = false;
            for (var i = 0; i < ANALYZER_RULE_PREFIXES.length; i++) {
              var p = ANALYZER_RULE_PREFIXES[i];
              if (p && stem.indexOf(p) === 0 && stemBare.indexOf(p) === 0 &&
                  stem.length - p.length >= 3) {
                outer.push(p);
                stem = stem.slice(p.length);
                stemBare = stemBare.slice(p.length);
                strippedAny = true;
                break;
              }
            }
          }
          var rb = analyzerRuleBased(stem, rootIndex, stemBare);
          if (!rb) return null;
          return { stem: stem, stemBare: stemBare, outerPrefixes: outer, rb: rb };
        }
        /* جذع «كة» للمرحلة ٥-ج (C2): مثل analyzerAteStem لكن
           بتجريد السوابق الطويلة فقط (≥ حرفين: وال، بال، كال،
           فال، لل، ال) — فلا يُجرَّد «ب» المنفرد (حرف الجذر في
           «بركة») — مع شرط بقاء الجذع ≥ 3 أحرف بعد التجريد. */
        function analyzerKateStemLong(norm, bareWord, rootIndex) {
          var LONG = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];
          var stem = norm;
          var stemBare = bareWord;
          var outer = [];
          var strippedAny = true;
          while (strippedAny) {
            strippedAny = false;
            for (var i = 0; i < LONG.length; i++) {
              var p = LONG[i];
              if (p && stem.indexOf(p) === 0 && stemBare.indexOf(p) === 0 &&
                  stem.length - p.length >= 3) {
                outer.push(p);
                stem = stem.slice(p.length);
                stemBare = stemBare.slice(p.length);
                strippedAny = true;
                break;
              }
            }
          }
          var rb = analyzerRuleBased(stem, rootIndex, stemBare);
          if (!rb) return null;
          return { stem: stem, stemBare: stemBare, outerPrefixes: outer, rb: rb };
        }
        /* جذع «وة» — مرحلة قاعدة «وة»: الجذع ذو الحرفين + ة لا
           يُخترع له هاء ثالثة؛ بل يُجرَّب التضعيف/الواو (قو ←
           ق-و-و) مع التحقق من وجود الجذر حرفيًا في roots.json.
           تُجرَّد سابقة طويلة واحدة (≥ حرفين) و/أو لاحقة ضمير
           واحدة فقط (بلا تسلسل — فالتسلسل يسرّب «وألقوه/
           فألقوه»: و ← ال ← قوه) — ولا تُجرَّد سابقة من حرف
           واحد أبدًا (فهي حرف جذر هنا: س في «سويته»، و في
           «ويلتنا») — ويجب أن تطابق السابقة/اللاحقة الصيغة
           المطبَّعة والعارية معًا (فـ«وال/فال» لا تطابق
           «وألقوه/فألقوه» العارية لأنها بألف مهموزة). وبعد
           تجريد لاحقة ضمير، التاء الأخيرة أصلها ة (قوتكم ←
           قوت ← قوه). تعيد {recorded, display, weight, combo,
           stripPath} أو null. */
        function analyzerWawStem(norm, bareWord, rootIndex) {
          if (!norm || !bareWord || !rootIndex || typeof rootIndex.has !== 'function') return null;
          var trigger = bareWord.length >= 2 && bareWord.slice(-2) === 'وة';
          if (!trigger) {
            for (var ti = 0; ti < ANALYZER_PRONOUN_SUFFIXES.length; ti++) {
              var ts = ANALYZER_PRONOUN_SUFFIXES[ti];
              if (bareWord.length > ts.length && bareWord.slice(-ts.length) === ts) { trigger = true; break; }
            }
          }
          if (!trigger) return null;
          var LONG_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];
          var prefixes = [''].concat(LONG_PREFIXES);
          var suffixes = [''].concat(ANALYZER_PRONOUN_SUFFIXES);
          for (var pi = 0; pi < prefixes.length; pi++) {
            var pre = prefixes[pi];
            if (pre && (norm.indexOf(pre) !== 0 || bareWord.indexOf(pre) !== 0)) continue;
            var stemNorm = pre ? norm.slice(pre.length) : norm;
            var stemBare = pre ? bareWord.slice(pre.length) : bareWord;
            for (var si = 0; si < suffixes.length; si++) {
              var suf = suffixes[si];
              if (suf) {
                if (stemNorm.length <= suf.length + 1 || stemNorm.slice(-suf.length) !== suf) continue;
                if (stemBare.length <= suf.length + 1 || stemBare.slice(-suf.length) !== suf) continue;
              }
              var sNorm = suf ? stemNorm.slice(0, -suf.length) : stemNorm;
              var sBare = suf ? stemBare.slice(0, -suf.length) : stemBare;
              var teAsTah = false;
              var coreNorm = sNorm;
              var coreBare = sBare;
              if (suf && sNorm.length === 3 && sNorm.charAt(2) === 'ت' && sBare.length === 3 && sBare.charAt(2) === 'ت') {
                coreNorm = sNorm.slice(0, 2) + 'ه';
                coreBare = sBare.slice(0, 2) + 'ة';
                teAsTah = true;
              }
              if (coreNorm.length !== 3 || coreNorm.charAt(2) !== 'ه') continue;
              if (coreBare.length !== 3 || coreBare.charAt(2) !== 'ة') continue;
              var x = coreNorm.charAt(0);
              var y = coreNorm.charAt(1);
              var cands = [x + '-' + y + '-' + y, x + '-' + y + '-' + 'و'];
              for (var ci = 0; ci < cands.length; ci++) {
                if (rootIndex.has(cands[ci])) {
                  var sufs = teAsTah ? ['ت', suf] : (suf ? [suf] : []);
                  return {
                    recorded: cands[ci],
                    display: cands[ci],
                    weight: 'فعلة',
                    combo: { pre: pre, rest: coreNorm, suffixes: sufs },
                    stripPath: { preLen: pre.length, sufLen: (suf ? suf.length : 0) + (teAsTah ? 1 : 0),
                                 prefixes: pre ? [pre] : [], suffixes: sufs }
                  };
                }
              }
            }
          }
          return null;
        }
        /* جذع «ية» — مرحلة «ية» (انظر §31): الياء حرف جذر
           (وصية و-ص-ي) لا لاحقة، و«ية» زايدة على جذر صحيح
           (الجاهلية ج-ه-ل). القاعدة تُجرَّب فقط على الصيغ
           الخارجة من الفهرس (الفهرس أولى — تُستدعى بعد
           التجريد وتُغلَّب عليه بـ!stripped)، وتتحقق من وجود
           الجذر حرفيًا في roots.json قبل استعماله.
           (أ) «آية»: الصيغة (بعد تجريد «ه» ثم سابقة واحدة
           فقط) = «اي» ← أ-ي-و. الفرز بالرسم (قرار المستخدم):
           اللي أوله «آ» ← أ-ي-و، واللي أوله «أ» + شدة
           (أَيُّهَ) يبقى حرفًا، والعارية «ايه» ← أ-ي-و —
           فالشدة في الأصل هي الفارق (وتُفحص في orig قبل
           التطبيع). (ب) العامة: العارية تنتهي بـ«ية» حرفيًا
           (فتستثني الضمائر «عليه/فيه» و«ئة» «حمئة/كهيئة»)؛
           ثم تجريد «ية» وسابقة واحدة؛ جذع 4 حروف يُحذف منه
           الألف الواحدة إن وُجد الجذر (ثمان ← ثمن)، أو جذع
           حرفين + ي إن وُجد الجذر (وص ← وصي). بلا رجوع إلى
           واو (قريه ← ق-ر-و خطأ حين غاب ق-ر-ي)، وبلا معالجة
           جذع 3 حروف فيه ألف (جار ← ج-ر-ي خطأ). تعيد
           {recorded, display, weight, combo, stripPath} أو null. */
        function analyzerYehStem(orig, norm, bareWord, rootIndex) {
          if (!norm || !bareWord || !rootIndex || typeof rootIndex.has !== 'function') return null;
          var LONG_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];
          var SINGLE_PREFIXES = ['و', 'ب', 'ل', 'ف', 'ك'];
          /* سابقة واحدة فقط (طويلة ثم مفردة) — لا حلقة تجريد:
             تجريد الواو ثم اللام يأكل حرفي جذر (الولايه:
             ال + و + ل ← «اي» خطأ). يشترط بقاء حرفين على الأقل. */
          function stripOne(s) {
            for (var i = 0; i < LONG_PREFIXES.length; i++) {
              var p = LONG_PREFIXES[i];
              if (s.length - p.length >= 2 && s.indexOf(p) === 0) return { rest: s.slice(p.length), pre: p };
            }
            for (var j = 0; j < SINGLE_PREFIXES.length; j++) {
              var q = SINGLE_PREFIXES[j];
              if (s.length - q.length >= 2 && s.indexOf(q) === 0) return { rest: s.slice(q.length), pre: q };
            }
            return { rest: s, pre: '' };
          }
          function unifyHamza(s) {
            return s.replace(/آ/g, 'ا').replace(/أ/g, 'ا').replace(/إ/g, 'ا');
          }
          /* (أ) قاعدة «آية» — على المطبَّع (فيشمل العارية
             «ايه» المكتوبة بـ«ه»)، والفرز بالشدة في الأصل. */
          if (norm.length >= 3 && norm.slice(-2) === 'يه') {
            var st = stripOne(norm.slice(0, -1));
            if (st.rest === 'اي') {
              var b1 = bareWord;
              if (b1.slice(-1) === 'ة' || b1.slice(-1) === 'ه') b1 = b1.slice(0, -1);
              if ((!st.pre || b1.indexOf(st.pre) === 0) &&
                  unifyHamza(st.pre ? b1.slice(st.pre.length) : b1) === 'اي' &&
                  rootIndex.has('أ-ي-و') &&
                  (!orig || orig.indexOf(ANALYZER_SHADDA) === -1)) {
                return {
                  recorded: 'أ-ي-و',
                  display: 'أ-ي-و',
                  weight: 'فعلة',
                  /* isAyah: تعرُّف على كلمة كاملة («آية») لا
                     تجريد — فيُغلَّب على نتيجة تجريد مسجلة
                     (انظر موقع الاستدعاء): التجريد يشوّه
                     «الآية» إذ يجرّد «يه» لاحقةً فيبقى «الا»
                     ← أ-ل-ل، بينما القاعدة تعرف الكلمة كلها. */
                  isAyah: true,
                  combo: { pre: st.pre, rest: 'اي', suffixes: [] },
                  stripPath: { preLen: st.pre.length, sufLen: 0,
                               prefixes: st.pre ? [st.pre] : [], suffixes: [] }
                };
              }
            }
          }
          /* (ب) قاعدة «ية» العامة — على العارية (فيستثني
             الضمائر و«ئة»)، والجذع على المطبَّع. */
          if (bareWord.length >= 2 && bareWord.slice(-2) === 'ية') {
            var stemNorm = norm.slice(0, -2);
            var stemBare = bareWord.slice(0, -2);
            var st2 = stripOne(stemNorm);
            if (!st2.pre || stemBare.indexOf(st2.pre) === 0) {
              var chars = st2.rest.split('');
              if (chars.length === 4) {
                var idx = chars.indexOf('ا');
                if (idx >= 0) {
                  var cand = chars.slice(0, idx).concat(chars.slice(idx + 1)).join('-');
                  if (rootIndex.has(cand)) {
                    return {
                      recorded: cand,
                      display: cand,
                      weight: null,
                      combo: { pre: st2.pre, rest: st2.rest, suffixes: [] },
                      stripPath: { preLen: st2.pre.length, sufLen: 0,
                                   prefixes: st2.pre ? [st2.pre] : [], suffixes: [] }
                    };
                  }
                }
                return null;
              }
              if (chars.length === 2) {
                var yRoot = chars.concat(['ي']).join('-');
                if (rootIndex.has(yRoot)) {
                  return {
                    recorded: yRoot,
                    display: yRoot,
                    weight: null,
                    combo: { pre: st2.pre, rest: st2.rest, suffixes: [] },
                    stripPath: { preLen: st2.pre.length, sufLen: 0,
                                 prefixes: st2.pre ? [st2.pre] : [], suffixes: [] }
                  };
                }
                return null;
              }
            }
          }
          return null;
        }
        /* ——— قاعدة الأجوف (التحقق المستقل 2026-12-19) ———
           «باع» كانت مجهولة و«وباعوه» بجذر غلط بثقة (ب-ع-و)،
           و«سار/نام» بهمزة مخترعة. القاعدة محاكاة على المصحف
           والمعجم والأدب، وكل حارس من سرقة حقيقية ظهرت فيها
           (فراش، لبان، بنت، كلنا، ثابت، مساكين، فتاها).
           الصيغ: ماضٍ كامل، اسم فاعل، «م»، مضارع بالألف أو
           بواو/ياء مع لاحقة فعلية، وقصير (بعت) لا يعمل إلا
           بلا تجريد مسجل. حسم الواو والياء والهمزة من
           البيانات: لفظ الجذع، ثم مضارع مسجل، ثم العدد
           القرآني فائزًا صريحًا. ما لم تحسمه (قادوا) مجهول،
           لا جذر غلط بثقة. حدود معلنة: الرسم العاري الملتبس
           (تبيع، يسار، شدت بلا شدة)، والقصير الذي سبقه
           التجريد (عدت) أو جذر سالم بنفس الرسم (نمت). */
        var ANALYZER_HOLLOW_PRON = ['هما', 'كما', 'ها', 'هم', 'هن', 'كم', 'كن', 'ني', 'نا', 'ه', 'ك'];
        function analyzerHollowStem(orig, norm, bareWord, bareDoubled, wordIndex, lemmaMap, rootIndex, allowShort) {
          if (!norm || !bareWord || !rootIndex || typeof rootIndex.has !== 'function') return null;
          var keys = lemmaMap && lemmaMap.keys ? lemmaMap.keys : {};
          function countOf(r) { return typeof rootIndex.count === 'function' ? rootIndex.count(r) : 0; }
          function cons(c) { return !!c && 'اويءأإآؤئىة'.indexOf(c) === -1; }
          function strong(sufs) {
            return sufs.length > 0 && ['وا', 'و', 'تا', 'تم', 'تما', 'تن', 'ون', 'ين', 'ان'].indexOf(sufs[0]) !== -1;
          }
          /* منافس سالم بنفس الرسم: «فاعل» (ثابت/قانت/يشارك) أو
             «فعال» (فراش/لبان/نحاس/نعال) بجذر له ورود قرآني.
             اللواحق الفعلية الصريحة (وا/تا/ون…) تتجاوزه، وضمير
             الكاف والهاء بلا سابقة لا يُقرأ حرف جذر (باعك). */
          function competing(sufs, allowPronoun) {
            if (strong(sufs)) return false;
            for (var i = 0; i + 3 < norm.length; i++) {
              var a = norm.charAt(i), b = norm.charAt(i + 2), c = norm.charAt(i + 3);
              if (norm.charAt(i + 1) === 'ا' && cons(a) && cons(b) && cons(c) &&
                  !(allowPronoun && (c === 'ك' || c === 'ه')) && countOf(a + '-' + b + '-' + c) > 0) return true;
              b = norm.charAt(i + 1);
              if (norm.charAt(i + 2) === 'ا' && cons(a) && cons(b) && cons(c) &&
                  countOf(a + '-' + b + '-' + c) > 0) return true;
            }
            return false;
          }
          function matchSuffix(rest, groups) {
            for (var i = 0; i < groups.length; i++) {
              var s = groups[i][0], allowP = groups[i][1];
              if (rest === s) return s ? [s] : [];
              if (allowP && rest.indexOf(s) === 0) {
                var r = rest.slice(s.length);
                if (ANALYZER_HOLLOW_PRON.indexOf(r) !== -1) return s ? [s, r] : [r];
                if (s === 'تم' && r.charAt(0) === 'و' && ANALYZER_HOLLOW_PRON.indexOf(r.slice(1)) !== -1) return [s, r];
              }
            }
            return null;
          }
          function choose(c1, c2, stem, kind) {
            var cands = ['و', 'ي', 'أ'].map(function (m) { return c1 + '-' + m + '-' + c2; })
              .filter(function (r) { return rootIndex.has(r); });
            var hollow = cands.filter(function (r) { return r.split('-')[1] !== 'أ'; });
            if (!hollow.length) return null;
            var recs = keys[stem] || null;
            if (recs) {
              var inRec = cands.filter(function (r) {
                return recs.some(function (x) { return x[2] === r; });
              });
              if (kind === 'past' && !inRec.length) return null;
              var verb = inRec.filter(function (r) {
                return recs.some(function (x) { return x[2] === r && x[0].indexOf('فعل') !== -1; });
              });
              if (verb.length === 1) return { root: verb[0] };
              if (!verb.length && kind === 'past' && inRec.length === 1) return { root: inRec[0] };
            }
            var imp = hollow.filter(function (r) {
              var b = c1 + r.split('-')[1] + c2;
              return ['ي', 'ت', 'ن'].some(function (p) {
                var f = p + b;
                return (wordIndex && wordIndex[f] === r) ||
                  (keys[f] || []).some(function (x) { return x[2] === r && x[0].indexOf('فعل') !== -1; });
              });
            });
            if (imp.length === 1) return { root: imp[0] };
            var sorted = cands.slice().sort(function (a, b) { return countOf(b) - countOf(a); });
            if (countOf(sorted[0]) >= 2 && (sorted.length === 1 || countOf(sorted[0]) > countOf(sorted[1])))
              return { root: sorted[0] };
            return { ambiguous: cands };
          }
          /* «فتاها/فتاه» من فتى المسجلة في الفهرس، لا فاء عطف
             و«تاه»: باقٍ ينتهي بألف وصيغته بالياء في الفهرس
             يحسم الكلمة لصاحبها قبل أي قاعدة أجوف. */
          if (wordIndex) {
            for (var pi = 0; pi < ANALYZER_HOLLOW_PRON.length; pi++) {
              var pn = ANALYZER_HOLLOW_PRON[pi];
              if (norm.length > pn.length + 1 && norm.slice(-pn.length) === pn) {
                var rem = norm.slice(0, -pn.length);
                if (rem.charAt(rem.length - 1) === 'ا' &&
                    Object.prototype.hasOwnProperty.call(wordIndex, rem.slice(0, -1) + 'ي')) return null;
              }
            }
          }
          var whole = keys[norm] || null;
          var tries = [];
          function add(kind, pre, stemStart, stemLen, stem, c1, c2, sufs, weight) {
            var ch = choose(c1, c2, stem, kind);
            if (!ch) return;
            if (whole && (!ch.root || !whole.some(function (x) { return x[2] === ch.root; }))) return;
            if (ch.ambiguous && (!strong(sufs) || kind === 'short')) return;
            tries.push({ kind: kind, pre: pre, stemStart: stemStart, stemLen: stemLen,
              sufs: sufs, root: ch.root || null, ambiguous: ch.ambiguous || null, weight: weight });
          }
          function doubledIn(a, b) {
            return (bareDoubled || []).some(function (d) { return d >= a && d < b; });
          }
          var pastGroups = [['وا', 0], ['و', 1], ['تا', 1], ['ت', 1], ['ا', 1], ['', 1]];
          var pres = ['', 'ول', 'فل', 'و', 'ف', 'ل'];
          var i, pre, r, sufs;
          for (i = 0; i < pres.length; i++) {
            pre = pres[i];
            if (pre && norm.indexOf(pre) !== 0) continue;
            r = norm.slice(pre.length);
            if (r.length >= 3 && cons(r.charAt(0)) && r.charAt(1) === 'ا' && cons(r.charAt(2)) &&
                bareWord.charAt(pre.length + 1) === 'ا') {
              sufs = matchSuffix(r.slice(3), pastGroups);
              if (sufs && bareWord.charAt(bareWord.length - 1) !== 'ة' &&
                  !doubledIn(pre.length, pre.length + 3) &&
                  !competing(sufs, !pre && sufs.length === 1 && ANALYZER_HOLLOW_PRON.indexOf(sufs[0]) !== -1) &&
                  !(sufs[0] === 'ا' && String(orig || '').indexOf('ً') !== -1))
                add('past', pre, pre.length, 3, r.slice(0, 3), r.charAt(0), r.charAt(2), sufs, 'فعل');
            }
          }
          if (tries.length) return tries[0];
          var npres = ['', 'وال', 'فال', 'بال', 'كال', 'ال', 'لل', 'و', 'ف', 'ب', 'ل', 'ك'];
          for (i = 0; i < npres.length; i++) {
            pre = npres[i];
            if (pre && norm.indexOf(pre) !== 0) continue;
            r = norm.slice(pre.length);
            if (r.length >= 4 && cons(r.charAt(0)) && r.charAt(1) === 'ا' && r.charAt(2) === 'ئ' && cons(r.charAt(3))) {
              sufs = matchSuffix(r.slice(4), [['ون', 0], ['ين', 0], ['ان', 0], ['ات', 1], ['', 1]]);
              if (sufs) add('part', pre, pre.length, 4, r.charAt(0) + 'ا' + r.charAt(3), r.charAt(0), r.charAt(3), sufs, 'فاعل');
            }
            if (r.length >= 4 && r.charAt(0) === 'م' && cons(r.charAt(1)) && r.charAt(2) === 'ا' && cons(r.charAt(3)) &&
                bareWord.charAt(pre.length + 2) === 'ا') {
              sufs = matchSuffix(r.slice(4), [['ات', 1], ['ان', 1], ['', 1]]);
              if (sufs) add('m', pre, pre.length, 4, r.slice(1, 4), r.charAt(1), r.charAt(3), sufs, 'مفعل');
            }
          }
          if (tries.length) return tries[0];
          var ipres = ['', 'وس', 'فس', 'و', 'ف', 'س', 'ل'];
          for (i = 0; i < ipres.length; i++) {
            pre = ipres[i];
            if (pre && norm.indexOf(pre) !== 0) continue;
            r = norm.slice(pre.length);
            if (r.length >= 4 && 'يتن'.indexOf(r.charAt(0)) !== -1 && cons(r.charAt(1)) && r.charAt(2) === 'ا' &&
                cons(r.charAt(3)) && bareWord.charAt(pre.length + 2) === 'ا') {
              sufs = matchSuffix(r.slice(4), [['ون', 1], ['ين', 1], ['ان', 1], ['ن', 1], ['', 1]]);
              if (sufs && bareWord.charAt(bareWord.length - 1) !== 'ة' && !competing(sufs, false) &&
                  !doubledIn(pre.length, pre.length + 4))
                add('impA', pre, pre.length, 4, r.slice(1, 4), r.charAt(1), r.charAt(3), sufs, 'يفعل (مضارع)');
            }
            if (r.length >= 4 && 'تن'.indexOf(r.charAt(0)) !== -1 && cons(r.charAt(1)) &&
                'وي'.indexOf(r.charAt(2)) !== -1 && cons(r.charAt(3))) {
              sufs = matchSuffix(r.slice(4), [['ون', 1], ['ين', 1], ['ان', 1], ['ن', 1]]);
              var cand = r.charAt(1) + '-' + r.charAt(2) + '-' + r.charAt(3);
              if (sufs && rootIndex.has(cand) && !(whole && !whole.some(function (x) { return x[2] === cand; })))
                tries.push({ kind: 'impTN', pre: pre, stemStart: pre.length, stemLen: 4,
                  sufs: sufs, root: cand, ambiguous: null, weight: 'يفعل (مضارع)' });
            }
          }
          if (tries.length) return tries[0];
          if (!allowShort) return null;
          for (i = 0; i < pres.length; i++) {
            pre = pres[i];
            if (pre && norm.indexOf(pre) !== 0) continue;
            r = norm.slice(pre.length);
            if (r.length < 3 || !cons(r.charAt(0)) || !cons(r.charAt(1))) continue;
            sufs = matchSuffix(r.slice(2), [['تما', 1], ['تم', 1], ['تن', 1], ['نا', 1], ['ت', 1]]);
            if (!sufs) continue;
            /* سالم بنفس الرسم (بنت/نمت/نبتها)، أو شدة في الجذع
               (شدّت/نصّته)، أو مضعّف قبل ضمير (قصته)، أو جذر
               سالم يبدأ بالسابقة نفسها (وجدتما/وصفنا/وطنت)،
               أو اسم ينتهي بنون قبل «نا» — كلها تسبق القصير. */
            if (sufs[0].charAt(0) === 'ت' && rootIndex.has(r.charAt(0) + '-' + r.charAt(1) + '-ت')) continue;
            if (doubledIn(pre.length, pre.length + 2)) continue;
            if (sufs[0] === 'ت' && sufs.length > 1 && countOf(r.charAt(0) + '-' + r.charAt(1) + '-' + r.charAt(1)) > 0) continue;
            if (pre && countOf(pre.charAt(pre.length - 1) + '-' + r.charAt(0) + '-' + r.charAt(1)) > 0) continue;
            if (sufs[0] === 'نا' && countOf(r.charAt(0) + '-' + r.charAt(1) + '-ن') > 0) continue;
            add('short', pre, pre.length, 2, r.charAt(0) + 'ا' + r.charAt(1), r.charAt(0), r.charAt(1), sufs, 'فعل');
          }
          return tries[0] || null;
        }
        function analyzerAnalyzeWord(pair, wordIndex, rootIndex, lemmaMap) {
          var orig = pair.orig;
          var norm = pair.norm;
          var bareInfo = analyzerBare(orig);
          var bareWord = bareInfo.bare;
          var bareDoubled = bareInfo.doubled;
          /* §46 — نقطة استشارة مبكرة لخريطة الرسم الدقيق: الصيغ
             بلا جذر (الخمسة + فمن + مننا + وكلا + الصيغة التالتة)
             عمرها ما بتوصل لاستشارة الخريطة في analyzerFinishWord
             (رجوعات الضمير/الحرف المبكرة + رجوع !found) — فالخريطة
             تستشار هنا اولا على الرسم الاصلي؛ ولو اطلقت يرجع
             analyzerFinishWord بالجذر المعين (نفس استدعاء محاكاة
             (ب) في بوابة §45 حرفيا: via=index). المفتاح بعد شيل
             الحركات مع ابقاء الشدة وموضعها — فالمكتوبة العارية
             «من» بلا شدة ما تطلقش (مفتاحها «من» مش «منّ»)، و«كلا»
             مش في الخريطة فكلا ×33 تفضل حرفا بلا جذر. */
          var spMap46 = analyzerSpellingMapLookup(orig);
          if (spMap46) {
            return analyzerFinishWord(orig, norm, bareWord, bareDoubled, spMap46, spMap46, 'index', null, false, null, lemmaMap, null, rootIndex);
          }
          function emptySeg() {
            return { prefixes: [], stem: bareWord, suffixes: [] };
          }
          /* حسم المتجانس بالتشكيل/الرسم الحرفي حين يوجد الدليل في
             الرسم نفسه (دورة 3) — العارية لا تصل هنا أبدًا. */
          var homoFlip = analyzerHomographDiacritic(orig, norm);
          if (homoFlip) {
            return analyzerFinishWord(orig, norm, bareWord, bareDoubled, homoFlip, homoFlip, 'diacritic', null, false, null, lemmaMap, null, rootIndex);
          }
          if (analyzerIsLoanword(norm)) {
            return { orig: orig, norm: norm, kind: 'unknown', root: null, recorded: null,
              weight: null, types: ['دخيل'], certain: false, via: 'loanword',
              segmentation: emptySeg(), forwardWeight: null };
          }
          /* (٠) ضمير منفصل — بلا جذر ولا حرف؛ إلا أن يُنقَذ بالألفاظ
             (وهَنَ/وَهْنٍ: و + هن، واللفظ «وهن» كلمة حقيقية بجذر و-ه-ن) */
          if (analyzerIsPronoun(norm)) {
            var rescuedP = analyzerLemmaRescue(orig, norm, bareWord, bareDoubled, wordIndex, lemmaMap);
            if (rescuedP) return analyzerApplyRescue(orig, norm, bareWord, bareDoubled, rescuedP, lemmaMap, rootIndex);
            return { orig: orig, norm: norm, kind: 'unknown', root: null, recorded: null,
              weight: null, types: [], certain: false, via: 'pronoun',
              segmentation: emptySeg(), forwardWeight: null };
          }
          /* (١) حرف — بلا جذر؛ إلا أن يُنقَذ بالألفاظ (بني، ولي،
             ثمنًا، هلَكَ، أذًى، وفَّى، منّي، أوهَنَ، كلاهما…) */
          if (analyzerIsParticle(norm)) {
            var rescued = analyzerLemmaRescue(orig, norm, bareWord, bareDoubled, wordIndex, lemmaMap);
            if (rescued) return analyzerApplyRescue(orig, norm, bareWord, bareDoubled, rescued, lemmaMap, rootIndex);
            /* قاعدة «ية» — مرحلة «ية» (انظر analyzerYehStem):
               «آية» (بما فيها «وايه») تُنقَذ من تصنيف الحرف
               إلى أ-ي-و؛ أما «أَيُّهَ» (شدة في الأصل) فتبقى
               حرفًا — الفرز بالرسم. */
            var yehP = analyzerYehStem(orig, norm, bareWord, rootIndex);
            if (yehP) {
              return analyzerFinishWord(orig, norm, bareWord, bareDoubled, yehP.recorded, yehP.display, 'rule',
                yehP.stripPath, false, yehP.weight, lemmaMap, yehP.combo, rootIndex);
            }
            var pSeg = analyzerParticleSegmentation(norm, bareWord);
            return { orig: orig, norm: norm, kind: 'particle', root: null, recorded: null,
              weight: null, types: ['حرف'], certain: true, via: 'particle',
              segmentation: pSeg, forwardWeight: null };
          }
          /* (١-أ) حرف بسابقة — §34: سابقة (و/ف/ل/ب/ك) + نواة حرفية
             أو ضميرية ← حرف بلا جذر وبلا وزن، قبل أي مطابقة
             (فهرس/أوزان). */
          if (analyzerIsPrefixedParticle(norm, bareWord)) {
            var ppSeg = { prefixes: [bareWord.slice(0, 1)], stem: bareWord.slice(1), suffixes: [] };
            return { orig: orig, norm: norm, kind: 'particle', root: null, recorded: null,
              weight: null, types: ['حرف'], certain: true, via: 'particle',
              segmentation: ppSeg, forwardWeight: null };
          }
          /* §53 — تركيب «جذر + حرف»: الصيغ الأربعون من بوابة §52
             (بعد فرع الحرف (١) وفرع الحرف بسابقة (١-أ) §34، وقبل
             الفهرس ومطابقة الأوزان) ← حرف بلا جذر وبلا وزن. */
          var rp53 = analyzerRootParticleLookup(orig);
          if (rp53) {
            return { orig: orig, norm: norm, kind: 'particle', root: null, recorded: null,
              weight: null, types: ['حرف'], certain: true, via: 'particle',
              segmentation: rp53, forwardWeight: null };
          }
          /* Phase 7 Batch B: كلمة عارية بصيغة خلافية (بكي/لقي)
             ليست في الفهرس ← جذرها الموجود مباشرة. بعد فروع
             الحرف و§53 فلا تمسّ حرفًا (كدي تبقى حرفًا). */
          if (Object.prototype.hasOwnProperty.call(ANALYZER_VARIANT_BARE, norm) &&
              !(wordIndex && Object.prototype.hasOwnProperty.call(wordIndex, norm))) {
            var varTarget = ANALYZER_VARIANT_BARE[norm];
            return analyzerFinishWord(orig, norm, bareWord, bareDoubled, varTarget, varTarget, 'index', null, false, null, lemmaMap, null, rootIndex);
          }
          var found = null;
          var via = null;
          var stripPath = null;
          var teVariant = false;
          var directRoot = analyzerDirectWithHamza(norm, wordIndex);
          if (directRoot) {
            found = directRoot;
            via = 'index';
          } else {
            var lemLight = analyzerLemmaLight(norm, lemmaMap, bareWord, bareDoubled);
            if (lemLight) {
              return analyzerFinishWord(orig, norm, bareWord, bareDoubled, lemLight.root, lemLight.root, 'lemma',
                { preLen: lemLight.pre.length, sufLen: lemLight.suf.length,
                  prefixes: lemLight.pre ? [lemLight.pre] : [], suffixes: lemLight.suf ? [lemLight.suf] : [],
                  remainder: lemLight.key }, false, null, lemmaMap, null, rootIndex);
            }
            var stripped = analyzerStripLookup(norm, wordIndex);
            /* (٢أ) قاعدة «اة» على الجذع — تحكم الكلمة المنتهية
               بـ«اة»: يُحلَّل جذعها بعد تجريد السوابق؛ فإن أعطى
               جذرًا مسجلًا استُخدم — إلا إذا كان الجذر من تفضيل
               «اة» وكان للتجريد نتيجة، فتبقى نتيجة التجريد
               (فـ«مناة» تجريدها م-ن-ن صحيح وتفضيل جذعها م-ن-ي
               خاطئ). و«البركة» لا تصل إليها هذه الخطوة أصلًا —
               «بركة» تنتهي بـ«كة» لا «اة» — بل يصل إليها امتداد
               «كة» أدناه (المرحلة ٥-ج، C2) فيعطيها ب-ر-ك. وإن لم
               يعطِ الجذع جذرًا يُترَك السلوك الحالي. */
            var ateStem = null;
            if (bareWord && bareWord.length >= 2 && bareWord.slice(-2) === 'اة') {
              ateStem = analyzerAteStem(norm, bareWord, rootIndex);
            }
            /* امتداد «كة» لخطوة (٢أ) — المرحلة ٥-ج (C2): الكلمة
               العارية تنتهي بـ«كة» (وليس بـ«اة»)، وفقط حين لا يعمل
               جذع «اة» (!ateStem) — وبجذع السوابق الطويلة فقط. */
            var kateStem = null;
            if (!ateStem && bareWord && bareWord.length >= 2 && bareWord.slice(-2) === 'كة') {
              kateStem = analyzerKateStemLong(norm, bareWord, rootIndex);
            }
            if (kateStem && (!stripped || !kateStem.rb.prefFired)) {
              var arbK = kateStem.rb;
              found = arbK.recorded;
              via = 'rule';
              var katePre = kateStem.outerPrefixes.slice();
              if (arbK.combo.pre) katePre.push(arbK.combo.pre);
              stripPath = { preLen: 0, sufLen: 0, prefixes: katePre, suffixes: arbK.combo.suffixes.slice() };
              katePre.forEach(function (p) { stripPath.preLen += p.length; });
              arbK.combo.suffixes.forEach(function (s) { stripPath.sufLen += s.length; });
              return analyzerFinishWord(orig, norm, bareWord, bareDoubled, found, arbK.display, via,
                stripPath, false, arbK.weight, lemmaMap, arbK.combo, rootIndex);
            }
            if (ateStem && (!stripped || !ateStem.rb.prefFired)) {
              var arb = ateStem.rb;
              found = arb.recorded;
              via = 'rule';
              var atePre = ateStem.outerPrefixes.slice();
              if (arb.combo.pre) atePre.push(arb.combo.pre);
              stripPath = { preLen: 0, sufLen: 0, prefixes: atePre, suffixes: arb.combo.suffixes.slice() };
              atePre.forEach(function (p) { stripPath.preLen += p.length; });
              arb.combo.suffixes.forEach(function (s) { stripPath.sufLen += s.length; });
              return analyzerFinishWord(orig, norm, bareWord, bareDoubled, found, arb.display, via,
                stripPath, false, arb.weight, lemmaMap, arb.combo, rootIndex);
            }
            /* قاعدة «وة» — مرحلة قاعدة «وة» (انظر analyzerWawStem):
               تُغلَّب فقط حين لا توجد نتيجة تجريد مسجلة
               (stripped) — فالفهرس أولى. */
            var wawStem = null;
            if (bareWord && bareWord.length >= 2) {
              wawStem = analyzerWawStem(norm, bareWord, rootIndex);
            }
            if (wawStem && !stripped) {
              found = wawStem.recorded;
              via = 'rule';
              stripPath = wawStem.stripPath;
              return analyzerFinishWord(orig, norm, bareWord, bareDoubled, found, wawStem.display, via,
                stripPath, false, wawStem.weight, lemmaMap, wawStem.combo, rootIndex);
            }
            /* قاعدة «ية» — مرحلة «ية» (انظر analyzerYehStem):
               تُغلَّب فقط حين لا توجد نتيجة تجريد مسجلة
               (stripped) — فالفهرس أولى — إلا تعرُّف «آية»
               (isAyah): فهو تعرُّف على كلمة كاملة يُغلَّب على
               التجريد الذي يشوّهها («الآية» ← «الا» أ-ل-ل)؛
               وله سابقة في (٢أ) إذ تُغلَّب قاعدة «اة» على
               التجريد حين لا يعمل تفضيلها. */
            var yehStem = null;
            if (bareWord && bareWord.length >= 2) {
              yehStem = analyzerYehStem(orig, norm, bareWord, rootIndex);
            }
            if (yehStem && (!stripped || yehStem.isAyah)) {
              found = yehStem.recorded;
              via = 'rule';
              stripPath = yehStem.stripPath;
              return analyzerFinishWord(orig, norm, bareWord, bareDoubled, found, yehStem.display, via,
                stripPath, false, yehStem.weight, lemmaMap, yehStem.combo, rootIndex);
            }
            /* قاعدة الأجوف — بعد الفهرس المباشر وقواعد الجذوع،
               وقبل قبول التجريد: «بان/لام/كال» تجريدها يخترع
               باءً ولامًا حرفي جر، أما الصيغة القصيرة (بعت) فلا
               تعمل إلا إذا لم يجد التجريد شيئًا (كلنا/صرنا
               للفهرس). الصيغة الفعلية التي لم تحسمها البيانات
               (قادوا) ترجع مجهولة، لا بجذر غلط بثقة. */
            var hollowStem = analyzerHollowStem(orig, norm, bareWord, bareDoubled, wordIndex, lemmaMap, rootIndex, !stripped);
            if (hollowStem && hollowStem.ambiguous) {
              return { orig: orig, norm: norm, kind: 'unknown', root: null, recorded: null,
                weight: null, types: [], certain: false, via: null,
                segmentation: emptySeg(), forwardWeight: null };
            }
            if (hollowStem && hollowStem.root) {
              var hollowPath = { preLen: hollowStem.pre.length, sufLen: 0,
                prefixes: hollowStem.pre ? [hollowStem.pre] : [], suffixes: hollowStem.sufs.slice() };
              hollowStem.sufs.forEach(function (x) { hollowPath.sufLen += x.length; });
              return analyzerFinishWord(orig, norm, bareWord, bareDoubled, hollowStem.root, hollowStem.root, 'rule',
                hollowPath, false, hollowStem.weight, lemmaMap, null, rootIndex);
            }
            if (stripped) {
              /* حارس سرقة التجريد: سابقتان من حرف واحد وباقٍ قصير
                 («سلام» س+ل+ام) أو وزن مزيد صريح بلا سابقة يخالف
                 التجريد («متعاون» متفاعل لا متع+اون) — يُلغى
                 التجريد ويحسم القواعدي، وإلا مجهول معلن لا جذر
                 واثق غلط. «ال» في السوابق تحمي «وباليد». */
              var singles = stripped.prefixes.filter(function (p) { return p.length === 1; }).length;
              var guardRule = analyzerRuleBased(norm, rootIndex, bareWord);
              var guardRuleGood = guardRule && (!guardRule.combo.pre || guardRule.combo.pre.length >= 2 ||
                (lemmaMap && lemmaMap.keys && (lemmaMap.keys[guardRule.combo.rest] || []).some(function (r) {
                  return r[2] === guardRule.recorded; })));
              if (singles >= 2 && stripped.remainder.length <= 3 &&
                  stripped.prefixes.indexOf('ال') === -1 &&
                  !guardRuleGood) {
                return { orig: orig, norm: norm, kind: 'unknown', root: null, recorded: null,
                  weight: null, types: [], certain: false, via: null,
                  segmentation: emptySeg(), forwardWeight: null };
              }
              if ((singles >= 2 && stripped.remainder.length <= 3 && guardRuleGood) ||
                  (guardRule && !guardRule.combo.pre && guardRule.recorded !== stripped.root &&
                   guardRule.weight === 'متفاعل')) {
                stripped = null;
              }
            }
            if (stripped) {
              found = stripped.root;
              via = 'strip';
              stripPath = { preLen: 0, sufLen: 0, prefixes: stripped.prefixes, suffixes: stripped.suffixes, remainder: stripped.remainder };
              stripped.prefixes.forEach(function (p) { stripPath.preLen += p.length; });
              stripped.suffixes.forEach(function (s) { stripPath.sufLen += s.length; });
              teVariant = stripped.teVariant;
            } else {
              var rb = analyzerRuleBased(norm, rootIndex, bareWord);
              if (rb) {
                found = rb.recorded;
                via = 'rule';
                stripPath = { preLen: rb.combo.pre.length, sufLen: 0, prefixes: rb.combo.pre ? [rb.combo.pre] : [], suffixes: rb.combo.suffixes.slice() };
                rb.combo.suffixes.forEach(function (s) { stripPath.sufLen += s.length; });
                return analyzerFinishWord(orig, norm, bareWord, bareDoubled, found, rb.display, via,
                  stripPath, false, rb.weight, lemmaMap, rb.combo, rootIndex);
              }
            }
          }
          if (!found) {
            return { orig: orig, norm: norm, kind: 'unknown', root: null, recorded: null,
              weight: null, types: [], certain: false, via: null,
              segmentation: emptySeg(), forwardWeight: null };
          }
          return analyzerFinishWord(orig, norm, bareWord, bareDoubled, found, found, via,
            stripPath, teVariant, null, lemmaMap, null, rootIndex);
        }
        /* تقطيع الحرف للعرض: واو عطف اختيارية سابقة، ثم الأساس، ثم
           لاحقة ضمير اختيارية. بالصيغة العارية. */
        function analyzerParticleSegmentation(norm, bareWord) {
          var preLen = 0;
          var w = norm;
          if (w.charAt(0) === 'و') { w = w.slice(1); preLen = 1; }
          if (ANALYZER_PARTICLE_COMPOUNDS.indexOf(w) !== -1) {
            return { prefixes: preLen ? [bareWord.slice(0, 1)] : [], stem: bareWord.slice(preLen), suffixes: [] };
          }
          if (ANALYZER_PARTICLE_BASES.indexOf(w) !== -1) {
            return { prefixes: preLen ? [bareWord.slice(0, 1)] : [], stem: bareWord.slice(preLen), suffixes: [] };
          }
          for (var i = 0; i < ANALYZER_PRONOUN_SUFFIXES.length; i++) {
            var s = ANALYZER_PRONOUN_SUFFIXES[i];
            if (w.length > s.length && w.slice(-s.length) === s &&
                ANALYZER_PARTICLE_BASES.indexOf(w.slice(0, -s.length)) !== -1) {
              return {
                prefixes: preLen ? [bareWord.slice(0, 1)] : [],
                stem: bareWord.slice(preLen, bareWord.length - s.length),
                suffixes: [bareWord.slice(bareWord.length - s.length)]
              };
            }
          }
          return { prefixes: [], stem: bareWord, suffixes: [] };
        }
        /* إتمام تحليل كلمة وُجد جذرها: التقطيع (بتحسين يبحث عن
           جذع مفسَّر بلفظ معجمي أو بوزن صارم)، والوزن المعروض،
           والنوع. combo تركيبة التجريد للمسار القواعدي (أو null). */
        function analyzerFinishWord(orig, norm, bareWord, bareDoubled, recorded, display, via,
            stripPath, teVariant, forwardWeight, lemmaMap, combo, rootIndex) {
          /* خريطة الرسم الدقيق (§44): الصيغة المشكَّلة نفسها لها
             جذر مسجَّل يسبق الفهرس — فالفهرس (بمفتاحه المطبَّع
             بلا شدة ولا حركات) غلط لهذه الصيغ. تُستشار قبل
             §38/(ج3)؛ ولو أطلقت فالجذر الجديد يُحسب عليه
             التقطيع والوزن لا القديم. */
          var spMap44 = analyzerSpellingMapLookup(orig);
          if (spMap44) { recorded = spMap44; display = spMap44; }
          /* Phase 7 Batch B: نتيجة بصيغة خلافية (ب-غ-ي) ليست
             جذرًا مسجلًا ← تُحوَّل إلى جذرها الموجود (ب-غ-و). */
          if (Object.prototype.hasOwnProperty.call(ANALYZER_VARIANT_ROOTS, recorded)) {
            recorded = ANALYZER_VARIANT_ROOTS[recorded];
            display = recorded;
          }
          /* قاعدة الشدة المضيَّقة (§38): الجذر المضعّف يتقدَّم على
             المرجَع حين تنطبق شروطه — قبل التقطيع والوزن، فيُحسبان
             على الجذر الجديد لا القديم. */
          if (rootIndex) {
            var gem38 = analyzerShaddaGeminate(orig, recorded, rootIndex);
            if (gem38) { recorded = gem38; display = gem38; }
          }
          /* قاعدة (ج3) — §40: «ال» + C1C2ّ، نفس موضع §38. */
          if (rootIndex) {
            var gem40 = analyzerAlGeminate(orig, recorded, rootIndex);
            if (gem40) { recorded = gem40; display = gem40; }
          }
          /* التاء المربوطة المُدرَكة تاءً قبل ضمير (مكتبتها):
             إذا كان أقرب لاحقة للجذع 'ت' ويليها ضمير، فالـ'ت' أصلها
             ة — تُعاد إلى الجذع (مكتبة) وتُحذف من اللواحق. */
          var teRestored = false;
          if (combo && combo.suffixes.length >= 2 && combo.suffixes[0] === 'ت' &&
              ANALYZER_PRONOUN_SUFFIXES.indexOf(combo.suffixes[1]) !== -1) {
            teRestored = true;
          }
          /* — التقطيع — */
          var seg;
          var stemNorm;
          var stemBare;
          var stemDoubled;
          if (via === 'rule' || via === 'rescue' || via === 'lemma') {
            /* مسارا rule وrescue: التقطيع من مسار البحث نفسه
               (stripPath) لا من التحسين — فمرشَّح الإنقاذ (ثمن ←
               ثمنا، كلا ← كلاهما) هو التقطيع الصحيح. */
            var preLen = stripPath.preLen;
            var sufLen = stripPath.sufLen;
            stemBare = bareWord.slice(preLen, bareWord.length - sufLen);
            stemNorm = norm.slice(preLen, norm.length - sufLen);
            if (teRestored) {
              stemBare = stemBare + 'ة';
              stemNorm = stemNorm + 'ه';
            }
            stemDoubled = bareDoubled.filter(function (d) { return d >= preLen && d < bareWord.length - sufLen; })
              .map(function (d) { return d - preLen; });
            seg = {
              prefixes: stripPath.prefixes.map(function (p, i) {
                var off = 0;
                for (var k = 0; k < i; k++) off += stripPath.prefixes[k].length;
                return bareWord.slice(off, off + p.length);
              }),
              stem: stemBare,
              suffixes: (teRestored ? stripPath.suffixes.slice(1) : stripPath.suffixes).map(function (s, i) {
                var all = teRestored ? stripPath.suffixes.slice(1) : stripPath.suffixes;
                var off = bareWord.length;
                for (var k = i; k < all.length; k++) off -= all[k].length;
                return bareWord.slice(off, off + s.length);
              })
            };
          } else {
            /* مسارا index وstrip: تحسين التقطيع — جرّد سوابق ولواحق
               بأقل حروف مجرّدة أولًا، واقبل أول جذع «مفسَّر» (لفظ
               معجمي للجذر أو وزن صارم له). هذا يفكّ سوابق كان
               البحث السريع قد توقف عندها (فاستغفرناهم: ف +
               استغفر، لا فاستغفر جذعًا؛ الرحمان: ال + رحمان، لا
               ال + رحم + ان). وإن لم يُفسَّر أي جذع، يُؤخذ مسار
               البحث نفسه (strip) أو الكلمة كلها (index).
               «لله» حالة خاصة: ل + الله (الألف محذوفة رسمًا). */
            if (norm === 'لله') {
              seg = { prefixes: ['ل'], stem: 'الله', suffixes: [] };
              stemNorm = 'الله';
              stemBare = 'الله';
              stemDoubled = [];
            } else {
              var refined = analyzerRefineSegmentation(norm, bareWord, bareDoubled, recorded, lemmaMap);
              if (refined.found) {
                seg = refined.seg;
                stemNorm = refined.stemNorm;
                stemBare = refined.stemBare;
                stemDoubled = refined.stemDoubled;
              } else if (via === 'strip') {
                var preLen2 = stripPath.preLen;
                var sufLen2 = stripPath.sufLen;
                stemBare = bareWord.slice(preLen2, bareWord.length - sufLen2);
                stemNorm = stripPath.remainder;
                stemDoubled = bareDoubled.filter(function (d) { return d >= preLen2 && d < bareWord.length - sufLen2; })
                  .map(function (d) { return d - preLen2; });
                seg = {
                  prefixes: stripPath.prefixes.map(function (p, i) {
                    var off = 0;
                    for (var k = 0; k < i; k++) off += stripPath.prefixes[k].length;
                    return bareWord.slice(off, off + p.length);
                  }),
                  stem: stemBare,
                  suffixes: stripPath.suffixes.map(function (s, i) {
                    var off = bareWord.length;
                    for (var k = i; k < stripPath.suffixes.length; k++) off -= stripPath.suffixes[k].length;
                    return bareWord.slice(off, off + s.length);
                  })
                };
              } else {
                seg = { prefixes: [], stem: bareWord, suffixes: [] };
                stemNorm = norm;
                stemBare = bareWord;
                stemDoubled = bareDoubled;
              }
              /* تاء مربوطة مُدرَكة تاءً (رحمتها ← رحمة): إذا كان
                 الجذع ينتهي بتاء وصيغتها بالـة في الفهرس بالجذر
                 نفسه، تُعاد ةً. */
              if (teVariant && stemBare.charAt(stemBare.length - 1) === 'ت') {
                stemBare = stemBare.slice(0, -1) + 'ة';
                seg.stem = stemBare;
              }
            }
          }
          /* — الوزن والنوع — */
          var lemmaRecs = analyzerLookupLemma(stemNorm, recorded, lemmaMap);
          var lemmaPattern = null;
          var lemmaTypes = [];
          if (lemmaRecs) {
            lemmaRecs.forEach(function (r) {
              if (r[1]) lemmaPattern = r[1];
              analyzerPosToTypes(r[0]).forEach(function (t) {
                if (lemmaTypes.indexOf(t) === -1) lemmaTypes.push(t);
              });
            });
          }
          /* لله: النوع من لفظ «الله» نفسه (علم ← اسم). */
          if (norm === 'لله') {
            var allahRecs = analyzerLookupLemma('الله', recorded, lemmaMap);
            if (allahRecs) {
              allahRecs.forEach(function (r) {
                analyzerPosToTypes(r[0]).forEach(function (t) {
                  if (lemmaTypes.indexOf(t) === -1) lemmaTypes.push(t);
                });
              });
            }
          }
          /* الوزن الصارم على الجذع العاري (مع توسيع آ) — هو وحده
             مصدر الوزن المعروض؛ متغير الهمزة (قرآن ← قرءان)
             يغطيه توسيع آ في analyzerExpandBare. */
          var strictW = analyzerStrictWeightBare(stemBare, stemDoubled, recorded);
          var weight = strictW || lemmaPattern ||
            ((forwardWeight === 'فعلل' || forwardWeight === 'تفعلل' || forwardWeight === 'متفعل')
              ? (forwardWeight === 'متفعل' ? 'متفعّل' : forwardWeight) : null);
          if (!weight && via === 'lemma' && rootIndex) {
            var rbW = analyzerRuleBased(norm, rootIndex, bareWord);
            if (rbW && rbW.recorded === recorded) weight = rbW.weight;
          }
          if (via === 'lemma' && weight && seg.suffixes[0] === 'ة' && weight.slice(-1) !== 'ة') weight += 'ة';
          /* النوع: اتحاد نوع اللفظ المعجمي ونوع الوزن — فاللفظ
             قد يحدد وجهًا واحدًا (كتب: فعل) والوزن يبيح وجهين
             (فعل: فعل واسم) فيُعرض الوجهان معًا كما أمر المستخدم
             («اعرضهم كلهم»)، واللفظ أولًا في الترتيب. */
          var weightTypes = weight ? analyzerWeightToTypes(weight)
            : (forwardWeight ? analyzerWeightToTypes(forwardWeight) : []);
          var types = lemmaTypes.slice();
          weightTypes.forEach(function (t) {
            if (types.indexOf(t) === -1) types.push(t);
          });
          var certain = !!weight && types.length > 0 && via !== 'rule';
          return { orig: orig, norm: norm, kind: 'root', root: display, recorded: recorded,
            weight: weight, types: types, certain: certain, via: via,
            segmentation: seg, forwardWeight: forwardWeight || null };
        }
        /* تحسين تقطيع مطابقة مباشرة أو مجرَّدة: جرّد سوابق ولواحق
           (تركيبات التجريد القواعدي نفسها) واقبل أول جذع «مفسَّر»
           — لفظ معجمي للجذر أو وزن صارم له. تعيد {found, seg,
           stemNorm, stemBare, stemDoubled}؛ وfound كاذبة إن لم
           يُفسَّر أي جذع (فيأخذ المتصل مسار البحث نفسه). */
        function analyzerRefineSegmentation(norm, bareWord, bareDoubled, recorded, lemmaMap) {
          var combos = analyzerStripCombos(norm);
          for (var i = 0; i < combos.length; i++) {
            var c = combos[i];
            var stemNorm = c.rest;
            var stemBare = bareWord.slice(c.preLen, bareWord.length - (norm.length - c.preLen - c.rest.length));
            var stemDoubled = bareDoubled.filter(function (d) { return d >= c.preLen && d < bareWord.length - (norm.length - c.preLen - c.rest.length); })
              .map(function (d) { return d - c.preLen; });
            var explained = !!analyzerLookupLemma(stemNorm, recorded, lemmaMap);
            if (!explained) {
              explained = !!analyzerStrictWeightBare(stemBare, stemDoubled, recorded);
            }
            if (explained) {
              return {
                found: true,
                seg: {
                  prefixes: c.pre ? [bareWord.slice(0, c.preLen)] : [],
                  stem: stemBare,
                  suffixes: c.suffixes.map(function (s, j) {
                    var off = bareWord.length;
                    for (var k = j; k < c.suffixes.length; k++) off -= c.suffixes[k].length;
                    return bareWord.slice(off, off + s.length);
                  })
                },
                stemNorm: stemNorm,
                stemBare: stemBare,
                stemDoubled: stemDoubled
              };
            }
          }
          return {
            found: false,
            seg: { prefixes: [], stem: bareWord, suffixes: [] },
            stemNorm: norm,
            stemBare: bareWord,
            stemDoubled: bareDoubled
          };
        }
        /* ——— محرك الصرف المنظم (Phase 10) ———
           طبقة فوق نتيجة المحلل القائمة، لا تستبدلها ولا تغيّر
           الجذر الأساسي: تحوّل كل تحليل إلى مرشحين مرتبين
           بسمات وتقطيع وثقة منهجية وسلسلة أدلة لكل حقل.
           المصادر: نتيجة المحلل (فهرس/تجريد/قاعدة/رسم)،
           خريطة ألفاظ المشتقات، وسجل Phase 9 المعجمي إن جُلب.
           السمات غير المثبتة تبقى null صراحة؛ لا تحليل قسري
           للمجهول أو المعرّب، ولا احتمال إحصائي مدّعى. */
        var MORPH_POS_LABELS = {
          'noun': 'اسم', 'verb': 'فعل', 'adjective': 'صفة', 'proper-noun': 'علم',
          'pronoun': 'ضمير', 'relative-pronoun': 'اسم موصول', 'demonstrative': 'اسم إشارة',
          'preposition': 'حرف جر', 'negation': 'حرف نفي', 'prohibition': 'حرف نهي',
          'accusative-particle': 'حرف ناسخ', 'conditional': 'أداة شرط', 'conjunction': 'حرف عطف',
          'subordinating': 'حرف مصدري', 'restriction': 'أداة استثناء وحصر', 'certainty': 'حرف تحقيق',
          'interrogative': 'استفهام', 'exhortation': 'حرف تحضيض', 'surprise': 'حرف مفاجأة',
          'inceptive': 'حرف استفتاح', 'amendment': 'حرف استدراك', 'retraction': 'حرف إضراب',
          'detail': 'حرف تفصيل', 'answer': 'حرف جواب', 'aversion': 'حرف ردع',
          'future': 'حرف استقبال', 'explanation-exp': 'حرف تفسير (EXP في المصدر)',
          'interpretation-int': 'حرف تفسير (INT في المصدر)', 'supplemental': 'حرف زائد',
          'place-adverb': 'ظرف مكان', 'time-adverb': 'ظرف زمان', 'imperative-noun': 'اسم فعل أمر',
          'quranic-initials': 'حروف مقطعة', 'active-participle': 'اسم فاعل',
          'passive-participle': 'اسم مفعول', 'verbal-noun': 'مصدر', 'place-noun': 'اسم مكان',
          'instrument-noun': 'اسم آلة', 'instance-noun': 'اسم مرّة', 'intensive-form': 'صيغة مبالغة',
          'plural': 'جمع', 'past-verb': 'فعل ماضٍ', 'present-verb': 'فعل مضارع',
          'resembling-adjective': 'صفة مشبّهة', 'particle': 'حرف'
        };
        function morphFeature(value, method, evidence, confidence) {
          return { value: value || null, method: value ? method : 'unknown',
            evidence: value ? evidence : 'لا دليل كافٍ في البيانات أو القواعد الحالية',
            confidence: value ? confidence : 0 };
        }
        function morphRootClass(root) {
          if (!root) return { lengthClass: null, classes: [], handling: [] };
          var letters = root.split('-');
          var weak = ['و', 'ي', 'ا'];
          var hamza = ['ء', 'أ', 'إ', 'آ', 'ؤ', 'ئ'];
          var classes = [];
          var handling = [];
          var lengthClass = letters.length === 3 ? 'ثلاثي' : letters.length === 4 ? 'رباعي' : letters.length === 5 ? 'خماسي' : 'غير قياسي الطول';
          if (letters.length === 4) classes.push(letters[0] === letters[2] && letters[1] === letters[3] ? 'رباعي مكرر' : 'رباعي مجرد');
          if (letters.length === 5) classes.push('خماسي');
          if (letters.some(function (c) { return hamza.indexOf(c) !== -1; })) { classes.push('مهموز'); handling.push('معالجة همزة: كراسي الهمزة متغيرات رسم لا جذور مستقلة'); }
          var geminate = false;
          for (var i = 1; i < letters.length; i++) if (letters[i] === letters[i - 1]) geminate = true;
          if (geminate) { classes.push('مضعف'); handling.push('معالجة تضعيف: الحرف المكرر أصلان، والشدة في الرسم دليل لا حرف زائد'); }
          if (letters.length === 3) {
            var w0 = weak.indexOf(letters[0]) !== -1, w1 = weak.indexOf(letters[1]) !== -1, w2 = weak.indexOf(letters[2]) !== -1;
            if (w0 && w2) classes.push('لفيف مفروق');
            else if (w1 && w2) classes.push('لفيف مقرون');
            else if (w0) classes.push('مثال');
            else if (w1) classes.push('أجوف');
            else if (w2) classes.push('ناقص');
            else if (!geminate && !classes.length) classes.push('صحيح سالم');
            if (w0 || w1 || w2) handling.push('معالجة حرف علة: الأصل الضعيف يُربط بالجذر المسجل ولا يُستبدل تخمينًا');
          }
          return { lengthClass: lengthClass, classes: classes, handling: handling };
        }
        function morphAlignStem(stem, root) {
          var stemNorm = analyzerNormalize(stem || '');
          var letters = root ? root.split('-') : [];
          if (!stemNorm || !letters.length) return { infixes: [], augments: [], matched: false };
          function equiv(a, b) {
            if (a === b) return 3;
            if ('ءأإآؤئ'.indexOf(a) !== -1 && 'ءأإآؤئا'.indexOf(b) !== -1) return 2;
            if ('وياى'.indexOf(a) !== -1 && 'وياى'.indexOf(b) !== -1) return 2;
            if ((a === 'ة' && b === 'ت') || (a === 'ت' && b === 'ة')) return 1;
            return 0;
          }
          var best = null;
          function walk(ri, si, pos, score) {
            if (ri === letters.length) {
              if (!best || score > best.score || (score === best.score && pos.length < best.pos.length)) {
                best = { pos: pos.slice(), score: score };
              }
              return;
            }
            /* التضعيف قد يظهر حرفًا واحدًا مشددًا في الرسم. */
            if (ri > 0 && letters[ri] === letters[ri - 1] && pos.length) {
              walk(ri + 1, si, pos, score + 1);
            }
            for (var j = si; j < stemNorm.length; j++) {
              var s = equiv(letters[ri], stemNorm.charAt(j));
              if (s) walk(ri + 1, j + 1, pos.concat([j]), score + s - (j - si) * 0.1);
            }
          }
          walk(0, 0, [], 0);
          if (!best) return { infixes: [], augments: [], matched: false };
          var used = {};
          best.pos.forEach(function (p) { used[p] = true; });
          var first = Math.min.apply(null, best.pos), last = Math.max.apply(null, best.pos);
          var infixes = [], augments = [];
          for (var k = 0; k < stemNorm.length; k++) {
            if (!used[k]) {
              var item = { text: stemNorm.charAt(k), position: k,
                role: k < first ? 'زيادة قبل الأصول في الجذع' : k > last ? 'زيادة بعد الأصول في الجذع' : 'زيادة داخلية (infix)' };
              augments.push(item);
              if (k > first && k < last) infixes.push(item);
            }
          }
          return { infixes: infixes, augments: augments, matched: true, rootPositions: best.pos };
        }
        function morphFeatures(a, cand, lexical) {
          var seg = cand.segmentation || a.segmentation || { prefixes: [], stem: a.norm, suffixes: [] };
          var prefixes = seg.prefixes || [], suffixes = seg.suffixes || [];
          var suffix = suffixes.length ? suffixes[suffixes.length - 1] : '';
          var allSuffix = suffixes.join('');
          var stem = seg.stem || '';
          var pattern = cand.pattern || null;
          var pos = cand.posCodes || [];
          var isVerb = pos.indexOf('verb') !== -1 || pos.indexOf('past-verb') !== -1 || pos.indexOf('present-verb') !== -1;
          var isNominal = pos.some(function (c) { return ['noun','adjective','proper-noun','active-participle','passive-participle','verbal-noun','place-noun','instrument-noun'].indexOf(c) !== -1; });
          var orig = String(a.orig || '').replace(/[ۖ-ۭـ]/g, '');
          var lastVowelMark = '';
          for (var i = orig.length - 1; i >= 0; i--) {
            if ('ًٌٍَُِْ'.indexOf(orig.charAt(i)) !== -1) { lastVowelMark = orig.charAt(i); break; }
            if (/[\u0621-\u064A]/.test(orig.charAt(i))) break;
          }
          var F = {};
          F.pos = morphFeature(pos.length ? pos.map(function (c) { return MORPH_POS_LABELS[c] || c; }).join(' / ') : null,
            cand.posMethod || 'rule-based', cand.posEvidence || 'نوع المحلل أو الوزن', cand.posConfidence || 70);
          var gender = null, genderEv = '';
          if (isVerb && /ون$/.test(a.norm)) { gender = 'مذكر'; genderEv = 'نهاية «ون» في صيغة الفعل'; }
          else if (isVerb && /وا$/.test(a.norm)) { gender = 'مذكر'; genderEv = 'واو الجماعة في نهاية الفعل'; }
          else if (suffix === 'ات' || allSuffix.slice(-2) === 'ات') { gender = 'مؤنث'; genderEv = 'لاحقة جمع المؤنث «ات»'; }
          else if (suffix === 'ون' || suffix === 'ين') { gender = 'مذكر'; genderEv = 'لاحقة «' + suffix + '» في التقطيع'; }
          else if (suffix === 'وا') { gender = 'مذكر'; genderEv = 'واو الجماعة في التقطيع'; }
          else if (/ة$/.test(stem) && isNominal) { gender = 'مؤنث'; genderEv = 'تاء التأنيث في آخر الجذع'; }
          else if (pattern && /ة$/.test(pattern)) { gender = 'مؤنث'; genderEv = 'وزن مؤنث بالتاء: ' + pattern; }
          F.gender = morphFeature(gender, 'rule-based', genderEv, gender ? 82 : 0);
          var number = null, numberEv = '';
          if (isVerb && /(ون|وا)$/.test(a.norm)) { number = 'جمع'; numberEv = 'نهاية جمع في صيغة الفعل'; }
          else if (suffixes.some(function (x) { return ['نا','تم','تن'].indexOf(x) !== -1; })) { number = 'جمع'; numberEv = 'ضمير جمع في اللواحق'; }
          else if (suffix === 'ان') { number = 'مثنى'; numberEv = 'لاحقة المثنى «ان»'; }
          else if (suffix === 'ات' || allSuffix.slice(-2) === 'ات') { number = 'جمع'; numberEv = 'لاحقة جمع المؤنث «ات»'; }
          else if (suffix === 'ون' || suffix === 'وا') { number = 'جمع'; numberEv = 'لاحقة جمع «' + suffix + '»'; }
          else if (suffix === 'ين') { number = 'مثنى أو جمع مذكر سالم (غير محسوم)'; numberEv = '«ين» مشتركة بين المثنى والجمع في النصب والجر'; }
          else if (suffix === 'تم' || suffix === 'تن' || suffix === 'نا') { number = 'جمع'; numberEv = 'ضمير جمع «' + suffix + '»'; }
          else if (pattern && ['أفعال','مفاعل','فعالل','فعائل','أفعلاء'].indexOf(pattern) !== -1) { number = 'جمع'; numberEv = 'وزن جمع معروف: ' + pattern; }
          else if (pos.indexOf('plural') !== -1) { number = 'جمع'; numberEv = 'قسم كلام مسجل: جمع'; }
          F.number = morphFeature(number, 'rule-based', numberEv, number && number.indexOf('غير محسوم') === -1 ? 82 : 55);
          var person = null, personEv = '';
          if (isVerb && suffix === 'تم') { person = 'المخاطب'; personEv = 'ضمير «تم»'; }
          else if (isVerb && suffix === 'تن') { person = 'المخاطب'; personEv = 'ضمير «تن»'; }
          else if (isVerb && suffixes.indexOf('نا') !== -1) { person = 'المتكلم'; personEv = 'ضمير «نا» في لواحق الفعل'; }
          else if (isVerb && suffix === 'وا') { person = 'الغائب'; personEv = 'واو الجماعة'; }
          else if (isVerb && /^أ/.test(stem) && pattern && pattern.indexOf('مضارع') !== -1) { person = 'المتكلم'; personEv = 'همزة المضارعة'; }
          else if (isVerb && /^ن/.test(stem) && pattern && pattern.indexOf('مضارع') !== -1) { person = 'المتكلم'; personEv = 'نون المضارعة'; }
          else if (isVerb && /^ي/.test(stem)) { person = 'الغائب'; personEv = 'ياء المضارعة في أول الجذع'; }
          F.person = morphFeature(person, 'rule-based', personEv, person ? 78 : 0);
          var tense = null, tenseEv = '';
          if (pos.indexOf('past-verb') !== -1) { tense = 'ماضٍ'; tenseEv = 'قسم كلام مسجل في السجل المعجمي'; }
          else if (pos.indexOf('present-verb') !== -1 || (pattern && pattern.indexOf('مضارع') !== -1)) { tense = 'مضارع'; tenseEv = 'وزن/قسم مضارع: ' + (pattern || 'فعل مضارع'); }
          else if (isVerb && ['يستفعل','يفتعل','يتفعّل','يتفاعل','ينفعل','يفعل','يفاعل','يفعّل'].indexOf(pattern) !== -1) { tense = 'مضارع'; tenseEv = 'وزن مضارع: ' + pattern; }
          else if (isVerb && suffixes.some(function (x) { return ['ت','نا','تم','تن','وا'].indexOf(x) !== -1; })) { tense = 'ماضٍ'; tenseEv = 'ضمير رفع متصل بالفعل في اللواحق'; }
          else if (isVerb && /^[يتنأ]/.test(stem) && /(ون|ين|ان)$/.test(a.norm)) { tense = 'مضارع'; tenseEv = 'حرف مضارعة ونهاية إعرابية في الصيغة'; }
          else if (isVerb && pattern === 'فعل' && lastVowelMark === 'َ') { tense = 'ماضٍ'; tenseEv = 'وزن فعل وفتحة آخر الرسم المشكول'; }
          else if (prefixes.indexOf('س') !== -1 || a.norm.indexOf('سوف') === 0) { tense = 'مستقبل'; tenseEv = 'سين/سوف الاستقبال'; }
          F.tense = morphFeature(tense, pos.indexOf('past-verb') !== -1 || pos.indexOf('present-verb') !== -1 ? 'source-backed' : 'rule-based', tenseEv, tense ? 80 : 0);
          var voice = null, voiceEv = '';
          if (pattern === 'مفعول' || pattern === 'مفعولة' || pos.indexOf('passive-participle') !== -1) { voice = 'اسم مفعول'; voiceEv = 'الوزن/قسم الكلام يدل على المفعولية'; }
          else if (isVerb && /^[^ً-ٟ]ُ[^ً-ٟ]ِ/.test(orig)) { voice = 'مبني للمجهول'; voiceEv = 'ضم أول الفعل وكسر ما قبل آخره في الرسم المشكول'; }
          else if (isVerb && /^يُ/.test(orig) && /َ[^ً-ٟ]*ُ$/.test(orig)) { voice = 'مبني للمجهول'; voiceEv = 'صيغة مضارع مبني للمجهول في الرسم المشكول'; }
          F.voice = morphFeature(voice, 'rule-based', voiceEv, voice ? 84 : 0);
          var caseVal = null, caseEv = '';
          if (isNominal && !isVerb && (lastVowelMark === 'ُ' || lastVowelMark === 'ٌ')) { caseVal = 'مرفوع'; caseEv = 'علامة الرفع في آخر الرسم المشكول'; }
          else if (isNominal && !isVerb && (lastVowelMark === 'َ' || lastVowelMark === 'ً')) { caseVal = 'منصوب'; caseEv = 'علامة النصب في آخر الرسم المشكول'; }
          else if (isNominal && !isVerb && (lastVowelMark === 'ِ' || lastVowelMark === 'ٍ')) { caseVal = 'مجرور'; caseEv = 'علامة الجر في آخر الرسم المشكول'; }
          else if (isNominal && suffix === 'ون') { caseVal = 'مرفوع'; caseEv = '«ون» علامة رفع جمع المذكر السالم'; }
          else if (isNominal && suffix === 'ان') { caseVal = 'مرفوع'; caseEv = '«ان» علامة رفع المثنى'; }
          else if (isNominal && suffix === 'ين') { caseVal = 'منصوب أو مجرور (غير محسوم)'; caseEv = '«ين» للنصب والجر معًا'; }
          else if (isNominal && prefixes.some(function (p) { return ['ب','ل','ك'].indexOf(p) !== -1; })) { caseVal = 'مجرور'; caseEv = 'حرف جر سابق في التقطيع'; }
          F.case = morphFeature(caseVal, 'rule-based', caseEv, caseVal && caseVal.indexOf('غير محسوم') === -1 ? 86 : 55);
          var mood = null, moodEv = '';
          if (isVerb && tense === 'مضارع' && lastVowelMark === 'ُ') { mood = 'مرفوع'; moodEv = 'ضمة آخر المضارع'; }
          else if (isVerb && tense === 'مضارع' && lastVowelMark === 'َ') { mood = 'منصوب'; moodEv = 'فتحة آخر المضارع'; }
          else if (isVerb && tense === 'مضارع' && lastVowelMark === 'ْ') { mood = 'مجزوم أو أمر (غير محسوم)'; moodEv = 'سكون آخر الفعل بلا سياق'; }
          else if (isVerb && (suffix === 'ون' || /ون$/.test(a.norm))) { mood = 'مرفوع'; moodEv = 'ثبوت النون'; }
          F.mood = morphFeature(mood, 'rule-based', moodEv, mood && mood.indexOf('غير محسوم') === -1 ? 84 : 50);
          var definiteness = null, defEv = '';
          if (prefixes.some(function (p) { return /ال$/.test(p); }) || a.norm === 'الله' || a.norm === 'لله') { definiteness = 'معرفة'; defEv = 'أداة التعريف «ال» في التقطيع/الرسم'; }
          else if (lastVowelMark && 'ًٌٍ'.indexOf(lastVowelMark) !== -1) { definiteness = 'نكرة'; defEv = 'تنوين في آخر الرسم المشكول'; }
          else if (pos.indexOf('proper-noun') !== -1) { definiteness = 'معرفة'; defEv = 'قسم كلام مسجل: علم'; }
          else if (isNominal && (['ها','هم','هن','كم','كن','نا','ه'].indexOf(suffix) !== -1 || (suffix === 'ي' && /ة$/.test(stem)))) { definiteness = 'معرفة'; defEv = 'إضافة إلى ضمير «' + suffix + '»'; }
          F.definiteness = morphFeature(definiteness, pos.indexOf('proper-noun') !== -1 ? 'source-backed' : 'rule-based', defEv, definiteness ? 86 : 0);
          return F;
        }
        /* ——— الصرف المتقدم (Phase 11) ———
           تصنيف اشتقاقي وباب وعمليات صرفية فوق مرشح Phase 10،
           بلا تغيير الجذر الأساسي وبلا توليد صيغ. كل تصنيف له
           حالة صريحة: identified أو ambiguous أو unsupported،
           وطريقة: source-backed (قسم كلام/وزن مسجل) أو
           rule-based (مقابلة الجذع بالجذر/الوزن)؛ لا AI inference
           إطلاقًا في هذه الطبقة. الأبواب IX وXI–XV والقلب
           المكاني والشواذ لا سجل مصدري لها في بياناتنا الحالية،
           فتُوسم unsupported ولا تُخترع لها أمثلة. */
        var MORPH_RARE_PATTERNS = { 'انفعال': 2, 'مفاعلة': 2, 'أفاعل': 3, 'مفاعيل': 3,
          'استفعال': 5, 'افتعال': 6, 'انفعل': 8, 'مستفعل': 9, 'فعائل': 9, 'أفعلاء': 0 };
        function morphAdvanced(input) {
          var root = input.root || null;
          var pattern = input.pattern || null;
          var pos = input.posCodes || [];
          var seg = input.segmentation || { prefixes: [], stem: input.norm || '', suffixes: [], augments: [] };
          var stem = analyzerNormalize(seg.stem || input.norm || '');
          var orig = String(input.orig || '');
          var letters = root ? root.split('-') : [];
          var isVerb = pos.indexOf('verb') !== -1 || pos.indexOf('past-verb') !== -1 || pos.indexOf('present-verb') !== -1;
          var isNominal = pos.some(function (c) { return ['noun','adjective','proper-noun','active-participle',
            'passive-participle','verbal-noun','place-noun','instrument-noun','plural','intensive-form'].indexOf(c) !== -1; });
          var items = [];
          function add(id, group, label, status, method, evidence) {
            items.push({ id: id, group: group, label: label, status: status, method: method, evidence: evidence });
          }
          /* الباب: من الوزن + قسم الكلام فقط؛ «فعل/أفعل/فاعل»
             ملتبسة بلا قسم كلام حاسم فتبقى ambiguous. */
          var verbForm = null;
          var VF = [
            [['يفعل (مضارع)','يَفْعُلُ','يَفْعِلُ','يَفْعَلُ'], 'I', 'الباب الأول (مجرّد ثلاثي)'],
            [['فعّل','يفعّل'], 'II', 'الباب الثاني (فعّل)'],
            [['يفاعل','يُفاعِلُ','فاعَلَ'], 'III', 'الباب الثالث (فاعل)'],
            [['تفعّل','يتفعّل'], 'V', 'الباب الخامس (تفعّل)'],
            [['تفاعل','يتفاعل'], 'VI', 'الباب السادس (تفاعل)'],
            [['انفعل','ينفعل'], 'VII', 'الباب السابع (انفعل)'],
            [['افتعل','يفتعل'], 'VIII', 'الباب الثامن (افتعل)'],
            [['استفعل','يستفعل'], 'X', 'الباب العاشر (استفعل)'],
            [['فعلل'], 'Q1', 'رباعي مجرّد (فعلل)'],
            [['تفعلل'], 'Q2', 'رباعي مزيد (تفعلل)']
          ];
          if (pattern && letters.length === 3 && pos.indexOf('preposition') === -1 &&
              pos.indexOf('negation') === -1 && pos.indexOf('prohibition') === -1) {
            for (var vi = 0; vi < VF.length; vi++) {
              if (VF[vi][0].indexOf(pattern) !== -1) {
                verbForm = { code: VF[vi][1], label: VF[vi][2], status: 'identified',
                  method: 'rule-based', evidence: 'الوزن المسجل «' + pattern + '»' };
                break;
              }
            }
            if (!verbForm && pattern === 'فعل') {
              verbForm = isVerb && !isNominal
                ? { code: 'I', label: 'الباب الأول (مجرّد ثلاثي)', status: 'identified', method: 'source-backed',
                    evidence: 'وزن «فعل» مع قسم كلام فعل' }
                : { code: null, label: 'باب غير محسوم: «فعل» قد يكون فعلًا مجرّدًا أو اسمًا/مصدرًا',
                    status: 'ambiguous', method: 'rule-based', evidence: 'الوزن وحده لا يحسم الباب' };
            }
            if (!verbForm && pattern === 'أفعل') {
              verbForm = isVerb && pos.indexOf('adjective') === -1
                ? { code: 'IV', label: 'الباب الرابع (أفعل)', status: 'identified', method: 'source-backed',
                    evidence: 'وزن «أفعل» مع قسم كلام فعل' }
                : { code: null, label: '«أفعل» ملتبس: باب رابع أو اسم تفضيل/صفة',
                    status: 'ambiguous', method: 'rule-based', evidence: 'الوزن «أفعل» مشترك بين الفعل المزيد والتفضيل/الصفة' };
            }
            if (!verbForm && pattern === 'تفعل') {
              verbForm = { code: null, label: '«تفعل» ملتبس بلا شدة: خامس (تفعّل) أو مضارع',
                status: 'ambiguous', method: 'rule-based', evidence: 'الرسم العاري لا يُظهر شدة العين' };
            }
          } else if (pattern && letters.length === 4) {
            if (pattern === 'فعلل') verbForm = { code: 'Q1', label: 'رباعي مجرّد (فعلل)', status: 'identified',
              method: 'rule-based', evidence: 'الوزن «فعلل» على جذر رباعي' };
            if (pattern === 'تفعلل') verbForm = { code: 'Q2', label: 'رباعي مزيد (تفعلل)', status: 'identified',
              method: 'rule-based', evidence: 'الوزن «تفعلل» على جذر رباعي' };
          }
          if (verbForm) add('verb-form-' + (verbForm.code || 'ambiguous'), 'verbForm', verbForm.label,
            verbForm.status, verbForm.method, verbForm.evidence);
          /* التصنيف الاشتقاقي من قسم الكلام المسجل أولًا، ثم الوزن. */
          var BROKEN = ['أفعال','مفاعل','فواعل','فعائل','مفاعيل','أفاعل','أَفْعال'];
          var MASDAR_PAT = ['تفعيل','تَفْعيل','افتعال','استفعال','مفاعلة','انفعال'];
          if (pos.indexOf('active-participle') !== -1)
            add('active-participle', 'derivation', 'اسم فاعل', 'identified', 'source-backed', 'قسم كلام مسجل: اسم فاعل');
          else if (['فاعل','فاعلة','فاعلون','فاعلين','فاعِل'].indexOf(pattern) !== -1 && !isVerb)
            add('active-participle', 'derivation', 'اسم فاعل', 'identified', 'rule-based', 'وزن «' + pattern + '» بلا قسم كلام فعل');
          else if (pattern === 'مفعّل' || pattern === 'مُفَعِّل')
            add('active-participle', 'derivation', 'اسم فاعل من الباب الثاني', 'identified', 'rule-based', 'وزن «' + pattern + '»');
          if (pos.indexOf('passive-participle') !== -1)
            add('passive-participle', 'derivation', 'اسم مفعول', 'identified', 'source-backed', 'قسم كلام مسجل: اسم مفعول');
          else if (['مفعول','مفعولة','مَفْعول'].indexOf(pattern) !== -1)
            add('passive-participle', 'derivation', 'اسم مفعول', 'identified', 'rule-based', 'وزن «' + pattern + '»');
          if (pattern === 'مستفعل')
            add('participle-x-ambiguous', 'derivation', '«مستفعل» ملتبس بلا تشكيل: اسم فاعل أو مفعول من الباب العاشر',
              'ambiguous', 'rule-based', 'كسر/فتح ما قبل الآخر غير ظاهر في الرسم العاري');
          if (pattern === 'مفعل' && isNominal)
            add('mufal-ambiguous', 'derivation', '«مفعل» ملتبس: اسم فاعل رابع أو مكان/زمان/آلة أو مصدر ميمي',
              'ambiguous', 'rule-based', 'الوزن وحده لا يحسم بين هذه الأصناف');
          if (pos.indexOf('verbal-noun') !== -1)
            add('masdar', 'derivation', 'مصدر', 'identified', 'source-backed', 'قسم كلام مسجل: مصدر');
          else if (MASDAR_PAT.indexOf(pattern) !== -1)
            add('masdar', 'derivation', 'مصدر' + (pattern === 'تفعيل' || pattern === 'تَفْعيل' ? ' الباب الثاني'
              : pattern === 'افتعال' ? ' الباب الثامن' : pattern === 'استفعال' ? ' الباب العاشر'
              : pattern === 'مفاعلة' ? ' الباب الثالث' : pattern === 'انفعال' ? ' الباب السابع' : ''),
              'identified', 'rule-based', 'وزن مصدر معروف: «' + pattern + '»');
          else if (pattern === 'فعالة' || pattern === 'فِعالة')
            add('masdar-ambiguous', 'derivation', '«فعالة» قد تكون مصدرًا أو اسمًا — غير محسوم',
              'ambiguous', 'rule-based', 'الوزن مشترك ولا قسم كلام مصدر مسجل');
          if (BROKEN.indexOf(pattern) !== -1)
            add('broken-plural', 'derivation', 'جمع تكسير', 'identified', 'rule-based', 'وزن جمع تكسير: «' + pattern + '»');
          else if (pos.indexOf('plural') !== -1)
            add('plural', 'derivation', 'جمع (نوعه غير مفصّل في المصدر)', 'identified', 'source-backed', 'قسم كلام مسجل: جمع');
          if (['فاعلون','فاعلين'].indexOf(pattern) !== -1 ||
              (isNominal && (seg.suffixes || []).some(function (s) { return s === 'ون' || s === 'ين' || s === 'ات'; })))
            add('sound-plural', 'derivation', 'جمع سالم (علامة الجمع في آخر الصيغة)', 'identified', 'rule-based',
              'نهاية جمع سالم في الوزن/التقطيع');
          else if (isNominal && /ات$/.test(stem) && stem.length > 3)
            add('sound-plural-ambiguous', 'derivation', 'نهاية «ات»: جمع مؤنث سالم غالبًا — غير محسوم بلا تقطيع/مصدر',
              'ambiguous', 'rule-based', '«ات» في آخر الجذع ولم تُفصل لاحقةً في التقطيع');
          if (pattern === 'فعيل' || pattern === 'فَعيل')
            add('diminutive-ambiguous', 'derivation', '«فعيل» صفة/مبالغة في بياناتنا؛ التصغير محتمل صرفيًا وغير مثبت لهذه الصيغة',
              'ambiguous', 'rule-based', 'لا سجل تصغير مصدري في البيانات الحالية');
          if (/يّ(ة)?[ًٌٍَُِْ]?$/.test(orig) && isNominal)
            add('nisba', 'derivation', 'نسب (ياء مشددة في آخر الصيغة)', 'identified', 'rule-based', 'ياء النسب المشددة ظاهرة في الرسم');
          if (pattern === 'أفعل' && pos.indexOf('adjective') !== -1 && !isVerb)
            add('elative-ambiguous', 'derivation', '«أفعل» صفة: اسم تفضيل أو صفة ألوان/عيوب — غير محسوم بلا سياق',
              'ambiguous', 'source-backed', 'وزن «أفعل» مع قسم كلام صفة');
          if (pos.indexOf('imperative-noun') !== -1)
            add('imperative-noun', 'derivation', 'اسم فعل أمر', 'identified', 'source-backed', 'قسم كلام مسجل: اسم فعل أمر');
          else if (input.features && input.features.mood && /أمر/.test(input.features.mood.value || ''))
            add('imperative-ambiguous', 'derivation', 'أمر أو مضارع مجزوم — غير محسوم بلا سياق',
              'ambiguous', 'rule-based', 'سكون آخر الفعل وحده لا يحسم الأمر');
          if (pos.indexOf('prohibition') !== -1 && pos.indexOf('negation') !== -1)
            add('prohibition-ambiguous', 'derivation', '«لا»: نفي أو نهي — السياق وحده يحسم',
              'ambiguous', 'source-backed', 'المصدر يسجل قسمي النفي والنهي معًا لهذه الصيغة');
          else if (pos.indexOf('prohibition') !== -1)
            add('prohibition', 'derivation', 'حرف نهي (طلب ترك الفعل)', 'identified', 'source-backed', 'قسم كلام مسجل: حرف نهي');
          var augmented = !!(verbForm && verbForm.code && verbForm.code !== 'I' && verbForm.code !== 'Q1') ||
            (seg.augments && seg.augments.length > 0);
          if (root && augmented)
            add('augmented', 'derivation', 'صيغة مزيدة (فيها حروف زيادة على الأصول)', 'identified', 'rule-based',
              verbForm && verbForm.code ? 'باب مزيد: ' + verbForm.label : 'زيادات الجذع بالمحاذاة');
          /* العمليات الصرفية: مقابلة الجذع بالأصول، بلا ادعاء مصدر. */
          var align = input.align || { augments: seg.augments || [], rootPositions: null, matched: false };
          var weak = ['و','ي','ا'];
          var hasWeak = letters.some(function (c) { return weak.indexOf(c) !== -1; });
          var uniquePos = align.rootPositions ? align.rootPositions.filter(function (p, i, arr) {
            return arr.indexOf(p) === i; }).length : null;
          var gemDup = letters.filter(function (c, i) { return i > 0 && c === letters[i - 1]; }).length;
          var missing = !!(root && align.matched && uniquePos !== null && uniquePos < letters.length - gemDup);
          if (root && !align.matched && stem) {
            /* المحاذاة تفشل أصلًا حين يُحذف أصل (قل/يعد): غياب
               حرف أصل بعينه عن الجذع مع حضور بقيته دليل حذف. */
            var absent = letters.filter(function (c) {
              return stem.indexOf(c) === -1 &&
                !(weak.indexOf(c) !== -1 && stem.indexOf('ا') !== -1);
            });
            if (absent.length && absent.length < letters.length) missing = true;
          }
          var weakSurfaceDiff = false;
          if (hasWeak && stem) {
            letters.forEach(function (c) {
              if ((c === 'و' || c === 'ي') && stem.indexOf(c) === -1 && stem.indexOf('ا') !== -1) weakSurfaceDiff = true;
            });
          }
          var mithalDeletion = !!(root && letters[0] === 'و' && stem &&
            'يتنأ'.indexOf(stem.charAt(0)) !== -1 && stem.indexOf('و') === -1);
          if (mithalDeletion) missing = true;
          if (root && (weakSurfaceDiff || (missing && hasWeak)))
            add('ilal', 'process', missing && !weakSurfaceDiff ? 'إعلال بالحذف (حرف العلة غير ظاهر في الجذع)'
              : 'إعلال بالقلب (حرف العلة ظاهر ألفًا في الجذع)', 'identified', 'rule-based',
              'مقابلة جذع «' + stem + '» بأصول الجذر ' + root);
          if (root && missing && !hasWeak)
            add('deletion', 'process', 'حذف أصل من ظاهر الجذع (أو إدغامه) — غير محسوم بينهما',
              'ambiguous', 'rule-based', 'مواضع الأصول الظاهرة أقل من حروف الجذر');
          var ibdalAug = (seg.augments || []).filter(function (x) {
            return (x.text === 'ط' || x.text === 'د') && x.position > 0 &&
              stem.charAt(x.position - 1) === letters[0] &&
              ((x.text === 'ط' && 'صضطظ'.indexOf(letters[0] || '') !== -1) ||
               (x.text === 'د' && 'دذز'.indexOf(letters[0] || '') !== -1));
          })[0];
          if (ibdalAug)
            add('ibdal', 'process', 'إبدال تاء الافتعال (' + ibdalAug.text + ' بدل التاء)',
              'identified', 'rule-based', 'زيادة «' + ibdalAug.text + '» بعد أول الجذر ' + letters[0] + ' في جذع «' + stem + '»');
          var hasShadda = orig.indexOf('ّ') !== -1 ||
            ['فعّل','تفعّل','فعّال','مفعّل','يفعّل','يتفعّل'].indexOf(pattern) !== -1;
          var geminate = letters.some(function (c, i) { return i > 0 && c === letters[i - 1]; });
          if (root && hasShadda && (geminate || ['فعّل','تفعّل','فعّال','مفعّل','يفعّل','يتفعّل'].indexOf(pattern) !== -1))
            add('idgham', 'process', 'إدغام/تضعيف ظاهر بالشدة', 'identified', 'rule-based',
              geminate ? 'جذر مضعف والشدة في الرسم/الوزن' : 'شدة عين الوزن');
          if (root && seg.augments && seg.augments.length)
            add('ziyada', 'process', 'زيادة: ' + seg.augments.map(function (x) { return x.text; }).join('، '),
              'identified', 'rule-based', 'محاذاة أصول الجذر داخل الجذع');
          if (letters.some(function (c) { return 'ءأإآؤئ'.indexOf(c) !== -1; }) ||
              /[ءأإآؤئ]/.test(stem))
            add('hamz', 'process', 'همز (همزة أصلية أو في الجذع؛ كرسيها رسم لا جذر مستقل)',
              'identified', 'rule-based', 'حروف الجذر/الجذع');
          if (root && geminate)
            add('tadif', 'process', 'تضعيف: أصلان متماثلان في الجذر', 'identified', 'rule-based', 'حروف الجذر ' + root);
          var rare = pattern && Object.prototype.hasOwnProperty.call(MORPH_RARE_PATTERNS, pattern) &&
            MORPH_RARE_PATTERNS[pattern] > 0 && MORPH_RARE_PATTERNS[pattern] <= 10
            ? { pattern: pattern, lemmaCount: MORPH_RARE_PATTERNS[pattern],
                label: 'وزن نادر في بياناتنا: «' + pattern + '» — ' + MORPH_RARE_PATTERNS[pattern] + ' لمّة في بيانات الأوزان',
                method: 'source-backed', evidence: 'عدّ لمّات الوزن في data/weights.json (عتبة الندرة: 10 لمّات فأقل)' }
            : null;
          if (rare) add('rare-pattern', 'rare', rare.label, 'identified', rare.method, rare.evidence);
          var unsupported = [];
          function unsup(id, label, evidence) {
            unsupported.push({ id: id, label: label, status: 'unsupported', method: 'unsupported', evidence: evidence });
          }
          if (!items.some(function (x) { return x.id.indexOf('diminutive') === 0; }))
            unsup('diminutive', 'التصغير', 'لا وزن تصغير مثبت بسجل مصدري في البيانات الحالية');
          if (!items.some(function (x) { return x.id === 'nisba'; }))
            unsup('nisba', 'النسب', 'لا ياء نسب مشددة ظاهرة ولا سجل نسب مصدري لهذه الصيغة');
          if (!items.some(function (x) { return x.id.indexOf('imperative') === 0; }))
            unsup('imperative', 'الأمر', 'لا قسم كلام أمر ولا سياق يحسمه في تحليل الكلمة المفردة');
          unsup('verb-forms-ix-xi-xv', 'الأبواب IX وXI–XV', 'لا وزن لها في جدول الأوزان ولا سجل معجمي في بياناتنا');
          unsup('metathesis', 'القلب المكاني', 'لا سجل مصدري للقلب المكاني في البيانات الحالية');
          unsup('shadh', 'الشواذ الصرفية', 'لا سجل شواذ مصدري في البيانات الحالية؛ الخلافات المعروفة معروضة في مواضعها');
          return { schemaVersion: 1, verbForm: verbForm,
            derivations: items.filter(function (x) { return x.group === 'derivation'; }),
            processes: items.filter(function (x) { return x.group === 'process'; }),
            rarePattern: rare, unsupported: unsupported,
            rootsAndAugments: root ? { roots: letters.slice(),
              augments: (seg.augments || []).map(function (x) { return x.text; }),
              prefixes: (seg.prefixes || []).slice(), suffixes: (seg.suffixes || []).slice() } : null,
            methodNote: 'فصل صريح: source-backed من سجل مسجل، rule-based من الوزن/المحاذاة، unsupported موسوم، ولا AI inference في هذه الطبقة' };
        }
        function morphologyAnalyzeWord(a, lemmaMap, lexical) {
          var candidates = [];
          var seen = {};
          var stemNorm = analyzerNormalize((a.segmentation && a.segmentation.stem) || a.norm || '');
          var lexicalExact = !!(lexical && lexical.normalizedForm === a.norm);
          var lexicalAlVariant = !!(lexical && !lexicalExact && a.norm.indexOf('ال') === 0 &&
            lexical.normalizedForm === a.norm.slice(2));
          if (lexical && !lexicalExact && !lexicalAlVariant) lexical = null;
          function posFromTypes(types) {
            var map = { 'اسم': 'noun', 'فعل': 'verb', 'صفة': 'adjective', 'حرف': 'particle', 'علم': 'proper-noun' };
            return (types || []).map(function (t) { return map[t]; }).filter(Boolean);
          }
          function addCandidate(c) {
            c.segmentation = c.segmentation || a.segmentation;
            var align = morphAlignStem(c.segmentation && c.segmentation.stem, c.root);
            c.segmentation = { prefixes: (c.segmentation && c.segmentation.prefixes) || [],
              stem: (c.segmentation && c.segmentation.stem) || a.norm,
              infixes: align.infixes, augments: align.augments,
              suffixes: (c.segmentation && c.segmentation.suffixes) || [] };
            c.rootClass = morphRootClass(c.root);
            c.features = morphFeatures(a, c, lexical);
            c.advanced = morphAdvanced({ orig: a.orig, norm: a.norm, root: c.root,
              pattern: c.pattern, posCodes: c.posCodes, segmentation: c.segmentation,
              features: c.features, align: align });
            c.advanced.derivations.concat(c.advanced.processes).forEach(function (x) {
              c.evidence = c.evidence || [];
              c.evidence.push({ field: 'advanced:' + x.id, method: x.method,
                source: x.method === 'source-backed' ? 'سجل Phase 9/قسم كلام مسجل' : 'قاعدة صرفية على الوزن/المحاذاة',
                detail: x.label + ' — ' + x.evidence + ' (' + x.status + ')' });
            });
            c.evidence = c.evidence || [];
            if (align.matched && align.augments.length) {
              c.evidence.push({ field: 'segmentation', method: 'rule-based',
                source: 'محاذاة أصول الجذر داخل الجذع',
                detail: 'زيادات الجذع: ' + align.augments.map(function (x) { return x.text + ' (' + x.role + ')'; }).join('، ') });
            }
            c.rootClass.handling.forEach(function (h) {
              c.evidence.push({ field: 'rootClass', method: 'rule-based', source: 'حروف الجذر المسجل', detail: h });
            });
            var key = [c.kind, c.root || '', c.lemma || '', c.pattern || '', (c.posCodes || []).join(',')].join('|');
            if (seen[key]) return;
            seen[key] = true;
            candidates.push(c);
          }
          if (a.kind === 'root') {
            var primaryPos = lexical && (lexicalExact || lexicalAlVariant) && lexical.posCodes && lexical.posCodes.length
              ? lexical.posCodes.slice() : posFromTypes(a.types);
            var primaryLemma = null, lemmaEvidence = null;
            if (lexical && lexical.lemma && lexical.root === a.recorded) {
              primaryLemma = lexical.lemma;
              lemmaEvidence = 'سجل Phase 9 المعجمي للصيغة';
            } else if (lemmaMap && lemmaMap.keys && lemmaMap.keys[stemNorm]) {
              var matching = lemmaMap.keys[stemNorm].filter(function (r) { return r[2] === a.recorded; });
              if (matching.length) { primaryLemma = stemNorm; lemmaEvidence = 'خريطة ألفاظ المشتقات على الجذع'; }
            }
            var baseScore = a.via === 'diacritic' ? 86 : a.via === 'index' ? 84 : a.via === 'lemma' ? 82 : a.via === 'strip' ? 78 : a.via === 'rescue' ? 74 : a.via === 'rule' ? 70 : 66;
            if (lexicalExact && lexical.root === a.recorded) baseScore += 6;
            if (primaryLemma) baseScore += 2;
            if (a.weight) baseScore += 2;
            if (primaryPos.length) baseScore += 1;
            if (lexical && ((lexical.lemmaLinks && lexical.lemmaLinks.length > 1) || primaryPos.length > 1)) baseScore -= 5;
            addCandidate({ kind: 'root', root: a.recorded, displayRoot: a.root, lemma: primaryLemma,
              form: a.orig, normalizedForm: a.norm, pattern: a.weight || (lexical && lexical.root === a.recorded ? lexical.pattern : null),
              posCodes: primaryPos, posMethod: lexical && lexical.posCodes && lexical.posCodes.length ? 'source-backed' : 'rule-based',
              posEvidence: lexical && lexical.posCodes && lexical.posCodes.length ? 'أقسام كلام سجل Phase 9 المعجمي' : 'نوع المحلل/الوزن',
              posConfidence: lexical && lexical.posCodes && lexical.posCodes.length ? 92 : 72,
              confidence: { score: Math.min(95, baseScore), level: baseScore >= 90 ? 'عالية' : baseScore >= 78 ? 'متوسطة' : 'منخفضة',
                basis: 'درجة منهجية من مسار الوصول وقوة الأدلة، ليست احتمالًا إحصائيًا' },
              status: 'primary', method: a.via === 'rule' ? 'rule-based' : 'source-backed',
              evidence: [
                { field: 'root', method: a.via === 'rule' ? 'rule-based' : 'source-backed',
                  source: a.via === 'diacritic' ? 'حسم بالتشكيل/الرسم الحرفي لمتجانس رسم' : a.via === 'index' ? 'فهرس الصيغ/خريطة الرسم/متغير الجذر' : a.via === 'lemma' ? 'لفظ معجمي مسجل في خريطة الألفاظ' : a.via === 'strip' ? 'تجريد السوابق واللواحق ثم فهرس الصيغ' : a.via === 'rescue' ? 'إنقاذ بالألفاظ المعجمية' : 'مطابقة وزن قواعدي مع جذر مسجل',
                  detail: 'الجذر المسجل ' + a.recorded + ' عبر مسار ' + (a.via || 'غير مسمى') },
                { field: 'pattern', method: a.weight ? 'rule-based' : 'unknown',
                  source: a.weight ? 'المطابق الصارم/لفظ المشتقات' : 'لا وزن مثبت',
                  detail: a.weight || 'الوزن مش متأكد' },
                { field: 'lemma', method: primaryLemma ? 'source-backed' : 'unknown',
                  source: lemmaEvidence || 'لا لمّة مربوطة لهذه الصيغة',
                  detail: primaryLemma || 'اللمّة غير مسجلة' }
              ] });
          } else if (a.kind === 'particle') {
            addCandidate({ kind: 'particle', root: null, displayRoot: null, lemma: lexical && lexical.lemma ? lexical.lemma : a.norm,
              form: a.orig, normalizedForm: a.norm, pattern: null,
              posCodes: lexical && lexical.posCodes && lexical.posCodes.length ? lexical.posCodes.slice() : ['particle'],
              posMethod: lexical && lexical.posCodes && lexical.posCodes.length ? 'source-backed' : 'rule-based',
              posEvidence: lexical && lexical.posCodes && lexical.posCodes.length ? 'سجل Phase 9 المعجمي' : 'قائمة الحروف وقواعد المحلل',
              posConfidence: 90,
              confidence: { score: 92, level: 'عالية', basis: 'تصنيف حرف بلا جذر؛ درجة منهجية لا احتمال إحصائي' },
              status: 'primary', method: 'rule-based',
              evidence: [{ field: 'root', method: 'rule-based', source: 'قواعد الحروف في المحلل', detail: 'حرف بلا جذر، ولا يُفرض عليه جذر' }] });
          } else if (a.via === 'pronoun') {
            addCandidate({ kind: 'pronoun', root: null, displayRoot: null, lemma: a.norm,
              form: a.orig, normalizedForm: a.norm, pattern: null, posCodes: ['pronoun'],
              posMethod: 'rule-based', posEvidence: 'قائمة الضمائر المنفصلة في المحلل', posConfidence: 90,
              confidence: { score: 90, level: 'عالية', basis: 'ضمير بلا جذر؛ درجة منهجية لا احتمال إحصائي' },
              status: 'primary', method: 'rule-based',
              evidence: [{ field: 'root', method: 'rule-based', source: 'قواعد الضمائر في المحلل', detail: 'ضمير منفصل بلا جذر' }] });
          }
          if (a.kind === 'unknown' && a.via !== 'pronoun') {
            var unknownClass = lexical && lexical.lexicalClass;
            addCandidate({ kind: unknownClass === 'arabized' || unknownClass === 'loanword' ? unknownClass : 'unknown',
              root: null, displayRoot: null, lemma: null, form: a.orig, normalizedForm: a.norm,
              pattern: null, posCodes: lexical && lexical.posCodes ? lexical.posCodes.slice() : [],
              posMethod: lexical && lexical.posCodes && lexical.posCodes.length ? 'source-backed' : 'unknown',
              posEvidence: lexical && lexical.posCodes && lexical.posCodes.length ? 'سجل Phase 9 المعجمي' : 'لا قسم كلام مثبت',
              posConfidence: lexical && lexical.posCodes && lexical.posCodes.length ? 85 : 0,
              confidence: { score: 0, level: 'لا تحليل', basis: 'المحلل لم يحسم جذرًا؛ الروابط المعجمية احتمالات بديلة فقط' },
              status: 'unknown', method: 'unknown',
              evidence: [{ field: 'root', method: 'unknown', source: 'المحلل', detail: 'مش متعرّف عليها؛ لا جذر قسري' }] });
          }
          if (lexical && lexical.lemmaLinks) {
            lexical.lemmaLinks.forEach(function (link) {
              var parts = String(link.lemmaId || '').split(':');
              if (parts.length < 3) return;
              var root = parts[1], lemma = parts.slice(2).join(':');
              if (a.kind === 'root' && root === a.recorded && candidates[0] && candidates[0].lemma === lemma) return;
              var share = lexical.frequency ? Math.min(1, (link.tokens || 0) / Math.max(1, lexical.frequency)) : 0;
              addCandidate({ kind: 'root', root: root, displayRoot: root, lemma: lemma,
                form: a.orig, normalizedForm: a.norm, pattern: null,
                posCodes: (lexical.posCodes || []).slice(), posMethod: 'source-backed',
                posEvidence: 'أقسام كلام سجل Phase 9 المعجمي', posConfidence: 88,
                confidence: { score: Math.round(58 + share * 30), level: share >= 0.5 ? 'متوسطة' : 'منخفضة',
                  basis: 'مرشح لمّة من مدوّنة المصحف؛ الدرجة من حصة توكنات الربط، لا احتمال سياقي' },
                status: 'alternative', method: 'source-backed',
                evidence: [{ field: 'lemma', method: 'source-backed', source: 'SRC-QURAN-CORPUS-DD عبر سجل Phase 9',
                  detail: 'ربط لمّة ' + lemma + ' بعدد ' + (link.tokens || 0) + ' توكنًا في المدوّنة' }] });
            });
          }
          if (lemmaMap && lemmaMap.keys) {
            [stemNorm, a.norm].forEach(function (key) {
              (lemmaMap.keys[key] || []).forEach(function (rec) {
                if (a.kind === 'root' && rec[2] === a.recorded && (!rec[1] || rec[1] === a.weight)) return;
                addCandidate({ kind: 'root', root: rec[2], displayRoot: rec[2], lemma: key,
                  form: a.orig, normalizedForm: a.norm, pattern: rec[1] || null,
                  posCodes: posFromTypes(String(rec[0] || '').split(/[·\/]/).map(function (x) { return x.trim(); })),
                  posMethod: 'source-backed', posEvidence: 'خريطة ألفاظ المشتقات', posConfidence: 82,
                  confidence: { score: rec[2] === a.recorded ? 68 : 62, level: 'منخفضة',
                    basis: 'مرشح لفظ معجمي بديل؛ لا يغيّر الجذر الأساسي' },
                  status: 'alternative', method: 'source-backed',
                  evidence: [{ field: 'lemma', method: 'source-backed', source: 'data/analyzer-lemmas.json',
                    detail: 'لفظ «' + key + '» مسجل على ' + rec[2] + (rec[1] ? ' بوزن ' + rec[1] : ' بلا وزن') }] });
              });
            });
          }
          if (a.maybeParticle) {
            addCandidate({ kind: 'particle', root: null, displayRoot: null, lemma: a.norm,
              form: a.orig, normalizedForm: a.norm, pattern: null, posCodes: ['particle'],
              posMethod: 'rule-based', posEvidence: 'احتمال حرف مسجل في المحلل', posConfidence: 55,
              confidence: { score: 45, level: 'منخفضة', basis: 'احتمال ثانٍ معلن، لا حسم بلا سياق' },
              status: 'alternative', method: 'rule-based',
              evidence: [{ field: 'root', method: 'rule-based', source: 'مسار الإنقاذ بالألفاظ', detail: 'ممكن تكون حرف؛ السياق وحده يحسم' }] });
          }
          if (!candidates.length) {
            var cls = lexical && lexical.lexicalClass;
            addCandidate({ kind: cls === 'arabized' || cls === 'loanword' ? cls : 'unknown',
              root: null, displayRoot: null, lemma: lexical && lexical.lemma ? lexical.lemma : null,
              form: a.orig, normalizedForm: a.norm, pattern: lexical && lexical.pattern ? lexical.pattern : null,
              posCodes: lexical && lexical.posCodes ? lexical.posCodes.slice() : [],
              posMethod: lexical && lexical.posCodes && lexical.posCodes.length ? 'source-backed' : 'unknown',
              posEvidence: lexical && lexical.posCodes && lexical.posCodes.length ? 'سجل Phase 9 المعجمي' : 'لا قسم كلام مثبت',
              posConfidence: lexical && lexical.posCodes && lexical.posCodes.length ? 85 : 0,
              confidence: { score: 0, level: 'لا تحليل', basis: 'لا مرشح موثوق؛ لا تحليل قسري' },
              status: 'unknown', method: 'unknown',
              evidence: [{ field: 'root', method: 'unknown', source: 'المحلل والسجل المعجمي',
                detail: cls === 'arabized' || cls === 'loanword' ? 'تصنيف معرّب/دخيل مسجل بلا جذر مفروض' : 'مش متعرّف عليها؛ لا جذر مخترع' }] });
          }
          candidates.sort(function (x, y) {
            var xp = x.status === 'primary' || x.status === 'unknown' ? 0 : 1, yp = y.status === 'primary' || y.status === 'unknown' ? 0 : 1;
            return xp - yp || y.confidence.score - x.confidence.score;
          });
          candidates.forEach(function (c, i) { c.rank = i + 1; });
          return { schemaVersion: 1, form: a.orig, normalizedForm: a.norm,
            status: candidates[0].status === 'unknown' ? 'unknown' : candidates.length > 1 ? 'ambiguous' : 'analyzed',
            lexicalRecord: lexical ? { id: lexical.id, exact: lexicalExact, alVariant: lexicalAlVariant,
              lexicalClass: lexical.lexicalClass, frequency: lexical.frequency,
              firstVerse: lexical.evidence && lexical.evidence.firstVerse ? lexical.evidence.firstVerse : null,
              sources: lexical.source || [] } : null,
            candidates: candidates };
        }
        /* خط الأنابيب كاملًا: (٠) ضمير منفصل ← unknown؛ (١) حرف ←
           particle؛ وفي (٠) و(١) تُجرَّب أولًا الإنقاذ بالألفاظ
           (analyzerLemmaRescue) فتُحلَّل الكلمة الحقيقية كلمةً
           مع «ممكن تكون حرف»؛ (٢) مطابقة مباشرة في الفهرس (مع متغيرات
           الهمزة) ← index؛ (٣) تجريد سوابق ولواحق والبحث في
           الفهرس ← strip؛ (٤) المحلل القواعدي ← rule؛ وإلا
           «مش متعرّف عليها» بلا أي جذر مخترع. النتيجة:
           {roots, unknown, particles, analyses} — roots جذور
           مرتبة بالعدد تنازليًا (ثم أبجديًا عند التعادل) مع
           الكلمات التي رجعت لكل جذر بترتيب ظهورها، وunknown
           الكلمات غير المتعرّف عليها بترتيب ظهورها (وتشمل
           الحروف — توافقًا رجعيًا مع الاختبارات والمسارات
           القديمة)، وparticles الكلمات المصنَّفة حرفًا بترتيب
           ظهورها، وanalyses تحليل كل كلمة بترتيب ظهورها
           (التقطيع والجذر والوزن والنوع). كل جذر يحمل root
           (للعرض) وrecorded (للرابط — قد يختلفان في الحرف
           الأخير فقط) وvia وweight (وزن أول كلمة في المجموعة). */
        function analyzeText(text, wordIndex, rootIndex, lemmaMap, lexicalByNorm) {
          var tokens = analyzerTokenize(text);
          var groups = {};
          var order = [];
          var unknown = [];
          var unknownSeen = {};
          var particles = [];
          var particlesSeen = {};
          var analyses = [];
          tokens.forEach(function (pair) {
            var a = analyzerAnalyzeWord(pair, wordIndex, rootIndex, lemmaMap);
            /* بديل متجانس معلن: التشكيل يشير لقراءة أخرى لا تُقلب
               أساسية (ذهب المصحف) — تُعلن لا تُخفى. */
            var homoAlt = analyzerHomographAlternative(pair.orig, pair.norm);
            if (homoAlt && homoAlt !== a.recorded) a.diacriticAlt = homoAlt;
            a.morphology = morphologyAnalyzeWord(a, lemmaMap,
              lexicalByNorm ? lexicalByNorm[a.norm] || null : null);
            analyses.push(a);
            if (a.kind === 'particle') {
              if (!particlesSeen[a.orig]) { particlesSeen[a.orig] = true; particles.push(a.orig); }
              if (!unknownSeen[a.orig]) { unknownSeen[a.orig] = true; unknown.push(a.orig); }
              return;
            }
            if (a.kind === 'root') {
              var g = groups[a.recorded];
              if (!g) {
                g = { root: a.root, recorded: a.recorded, count: 0, words: [], wordSeen: {}, via: a.via, weight: a.weight };
                groups[a.recorded] = g;
                order.push(g);
              }
              g.count++;
              if (!g.wordSeen[a.orig]) { g.wordSeen[a.orig] = true; g.words.push(a.orig); }
            } else if (!unknownSeen[a.orig]) {
              unknownSeen[a.orig] = true;
              unknown.push(a.orig);
            }
          });
          var roots = order.map(function (g) {
            return { root: g.root, recorded: g.recorded, count: g.count, words: g.words, via: g.via, weight: g.weight };
          });
          roots.sort(function (a, b) {
            return b.count - a.count || (a.root < b.root ? -1 : a.root > b.root ? 1 : 0);
          });
          return { roots: roots, unknown: unknown, particles: particles, analyses: analyses };
        }
        /* ANALYZER-END */
