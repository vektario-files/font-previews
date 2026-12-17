/**
 * Icon search: the one server function behind /icons.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/icons.functions-BZS5OOrO.mjs, which was ~1000 lines
 * and is the largest single function in the backend. The behaviour is ported
 * as it runs, including the two search sources it stitches together:
 *
 *   1. A prebuilt static index (public/icons-ext/ix3/<shard>.json) bucketed by
 *      a djb2-style hash of each keyword. Those hits carry negative ids and a
 *      direct svg_url, so they need no database row.
 *   2. The `icons` table, filtered with PostgREST `or` alternatives built from
 *      the Arabic/English synonym dictionaries below, then re-ranked in memory
 *      by a scoring pass that prefers a name match over a tag match.
 *
 * The first page also carries the curated featured strip (3D icons plus a
 * shuffled mix of lucide/phosphor line art and brand marks) when nothing is
 * being searched.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

/** Arabic headwords to English search words. One line per headword group. */
const AR = `

معده,بطن,هضم=stomach,belly,abdomen,digest,gut,organ,tummy,digestive
قلب=heart,love,cardio,heartbeat
رئه,رئتين=lung,lungs,breath,organ
كبد=liver,organ
كلي,كليه,كلاوي=kidney,organ
مخ,دماغ,عقل=brain,mind,head,think
سن,اسنان,ضرس=tooth,teeth,dental,dentist
عظم,عظام,عضم=bone,skeleton,skull
جمجمه=skull,skeleton
عين,عيون=eye,eyes,view,vision
اذن,ودن=ear,hearing,listen
انف,مناخير=nose,smell
فم,بق,شفايف=mouth,lips,kiss
يد,ايد,كف=hand,palm,hands,gesture
اصبع,صباع=finger,pointer,touch
قدم,رجل=foot,feet,leg,walk
وجه,وش=face,smile,emoji,head
شعر=hair,salon
دم=blood,drop,donate
جسم,جسد=body,human,person,anatomy
عضله,عضلات=muscle,biceps,fitness,strong
طفل,بيبي,رضيع=baby,child,kid,infant
بيت,منزل,دار=home,house,building
مدرسه=school,education,class,building
جامعه=university,college,graduation,campus
تعليم,تعلم,دراسه=education,learn,study,teach,school,graduation
معلم,مدرس,استاذ=teacher,teach,education,whiteboard
طالب,تلميذ=student,graduation,education
كتاب,كتب,مصحف=book,books,read,library,notebook
قلم=pen,pencil,write,edit
دفتر,كراسه=notebook,note,notepad,journal
سبوره=whiteboard,board,blackboard
شهاده=certificate,diploma,award,graduation
امتحان,اختبار=exam,test,quiz,checklist
سينما,فيلم,افلام=cinema,movie,film,video,theater,popcorn,clapperboard
مسرح=theater,stage,drama,mask
تلفزيون,تلفاز=tv,television,screen,monitor
شاشه=screen,monitor,display,tv
كاميرا,كمره,تصوير=camera,photo,photography,lens,picture
صوره,صور=image,picture,photo,gallery
فيديو,مقطع=video,play,movie,film
موسيقي,اغنيه,اغاني=music,song,note,audio,sound
ميكروفون,مايك=microphone,mic,voice,record,podcast
سماعه,سماعات=headphones,headset,earphones,audio
جيتار=guitar,music
بيانو=piano,music,keyboard
لعبه,العاب=game,gaming,controller,joystick,play
شطرنج=chess,game,strategy
كره=ball,football,soccer,sport,basketball
رياضه=sport,fitness,gym,exercise,run
جيم,نادي=gym,dumbbell,fitness,workout
جري,ركض=run,running,sport
سباحه=swim,swimming,pool,water
دراجه,عجله=bicycle,bike,cycling
سياره,عربيه,سيارات=car,vehicle,auto,automobile,drive,taxi
شاحنه,لوري=truck,delivery,cargo
حافله,اتوبيس,باص=bus,transport
قطار,مترو=train,metro,subway,rail
طياره,طائره,طيران=airplane,plane,flight,airport,travel
مطار=airport,plane,flight,travel
سفينه,مركب=ship,boat,sail,cruise
صاروخ=rocket,launch,space,startup
خريطه=map,location,navigation,pin
موقع,مكان,لوكيشن=location,pin,place,map,marker,gps
اتجاه,بوصله=compass,direction,navigation
عالم,دنيا,كوكب=globe,world,earth,planet,international
قمر,هلال=moon,crescent,night
شمس=sun,sunny,light,day,weather
نجمه,نجوم=star,favorite,rating,night
سحاب,غيم=cloud,weather,cloudy,storage
مطر,امطار=rain,rainy,weather,umbrella
ثلج=snow,snowflake,winter,cold
رعد,برق=thunder,lightning,bolt,storm,flash
رياح,هواء=wind,air,breeze,weather
حراره=temperature,thermometer,hot,heat,weather
نار,حريق,لهب=fire,flame,hot,burn
ماء,مياه,ميه=water,drop,liquid,tap
بحر,محيط=sea,ocean,wave,beach
شجره,شجر=tree,nature,forest,plant
نبات,زرع=plant,flower,leaf,garden,grow
زهره,ورده,ورد=flower,rose,bloom,floral,garden
جبل=mountain,hill,peak,nature
صحراء,رمل=desert,sand,dune
حيوان=animal,pet,wildlife
قطه,قط=cat,pet,kitten,animal
كلب=dog,pet,puppy,animal
حصان=horse,animal
جمل=camel,animal,desert
اسد=lion,animal
فيل=elephant,animal
سمكه,سمك=fish,sea,aquarium,seafood
طير,طائر,عصفور=bird,fly,animal
صقر=falcon,bird,hawk,eagle
دجاجه,فراخ=chicken,bird,poultry
بقره=cow,animal,milk
نحله=bee,honey,insect
حشره=bug,insect,mosquito
اكل,طعام=food,meal,eat,restaurant,dish
مطعم=restaurant,food,dining,fork,knife
بيتزا=pizza,food
برجر,همبرجر=burger,hamburger,food
بطاطس=potato,fries,food
لحم,لحمه=meat,steak,beef,food
ارز,رز=rice,bowl,food
خبز,عيش=bread,bakery,toast,food
جبن=cheese,dairy,food
بيض=egg,breakfast,food
لبن,حليب=milk,dairy,drink,bottle
قهوه=coffee,cup,drink,cafe,mug
شاي=tea,cup,drink,mug
عصير=juice,drink,fruit,glass
مشروب=drink,beverage,cup,glass,bottle
كوب,كباايه,فنجان=cup,mug,glass,coffee,tea
زجاجه,قزازه=bottle,drink,water,glass
تفاح=apple,fruit,food
موز=banana,fruit,food
برتقال=orange,fruit,citrus
عنب=grapes,fruit,wine
فراوله=strawberry,fruit,berry
بطيخ=watermelon,fruit,summer
ليمون=lemon,fruit,citrus
طماطم=tomato,vegetable,food
جزر=carrot,vegetable
بصل=onion,vegetable
ثوم=garlic,vegetable
فاكهه,فواكه=fruit,fruits,apple,banana
خضار,خضروات=vegetable,vegetables,carrot,salad
سلطه=salad,vegetable,healthy
حلويات,حلوي=dessert,sweet,candy,cake,sugar
كيك,كعكه,تورته=cake,birthday,dessert,bakery
ايس كريم,بوظه=icecream,ice cream,dessert,cone
شوكولاته=chocolate,candy,dessert
فشار=popcorn,snack,cinema
عسل=honey,bee,sweet
ملعقه=spoon,cutlery,eat
شوكه=fork,cutlery,eat
سكين=knife,cutlery,kitchen
طبق,صحن=plate,dish,food,dinner
مطبخ=kitchen,cooking,chef,stove
طبخ,طباخ,شيف=cook,chef,cooking,kitchen
ثلاجه=fridge,refrigerator,kitchen
غساله=washing machine,laundry,wash
فرن=oven,stove,kitchen,bake
مروحه=fan,air,cooling,wind
مكيف,تكييف=air conditioner,ac,cooling,snowflake
تليفون,هاتف,جوال,موبايل,محمول=phone,mobile,smartphone,cell,call
اتصال,مكالمه=call,phone,telephone,dial
رساله,رسايل,رسائل=message,chat,sms,mail,envelope,bubble
ايميل,بريد=email,mail,envelope,inbox,post
محادثه,دردشه,شات=chat,message,conversation,bubble,comment
تعليق,كومنت=comment,message,chat,reply
لايك,اعجاب=like,thumbs,heart,favorite
مشاركه,شير=share,send,social,link
رابط,لينك=link,url,chain,attach
اشعار,تنبيه,جرس=notification,bell,alert,alarm
منبه=alarm,clock,alert,bell
ساعه,وقت=clock,time,watch,hour
مؤقت,تايمر,عداد=timer,stopwatch,countdown,clock
تقويم,تاريخ=calendar,date,schedule,month,event
موعد,ميعاد,حجز=appointment,booking,schedule,calendar,reservation
جدول=table,schedule,grid,spreadsheet
قايمه,قائمه,لسته=list,menu,checklist,bullet
مهام,مهمه=task,todo,checklist,check
ملاحظه,ملاحظات,نوته=note,memo,sticky,notepad,pin
ملف,ملفات=file,document,folder,paper
مجلد,فولدر=folder,directory,files
مستند,وثيقه,ورقه=document,paper,file,page,doc
عقد,اتفاقيه=contract,agreement,document,signature
توقيع,امضاء,امضا=signature,sign,pen
طباعه,طابعه=print,printer,paper
حفظ=save,floppy,disk,bookmark
حذف,مسح=delete,trash,remove,bin
سله مهملات,زباله,قمامه=trash,bin,garbage,delete,waste
نسخ=copy,duplicate,clone,clipboard
تعديل,تحرير=edit,pencil,modify,write
بحث,ابحث=search,find,magnifier,lookup,zoom
تكبير,زوم=zoom,magnify,search
فلتر,تصفيه=filter,funnel,sort
ترتيب=sort,order,arrange,list
اعدادات,ضبط,ترس=settings,gear,cog,preferences,config
اداه,ادوات=tool,tools,wrench,hammer,repair
مطرقه,شاكوش=hammer,tool,legal,build
مفك=screwdriver,tool,repair
صيانه,تصليح,اصلاح=maintenance,repair,fix,wrench,tools
بناء,انشاءات=construction,build,building,crane,hardhat
مبني,عماره,برج=building,tower,office,skyscraper,apartment
مصنع=factory,industry,plant
شركه,مؤسسه,اعمال=company,business,office,briefcase,building
مكتب=office,desk,workplace,briefcase
حقيبه,شنطه=bag,briefcase,suitcase,backpack,handbag
سفر,رحله,سياحه=travel,trip,journey,tourism,vacation,luggage
فندق=hotel,bed,building
سرير,نوم=bed,sleep,bedroom
كرسي,مقعد=chair,seat,furniture
طاوله,ترابيزه=table,desk,furniture
مصباح,لمبه,نور,اضاءه=lamp,bulb,light,idea,lightbulb
فكره,ابتكار,ابداع=idea,lightbulb,creative,innovation
باب=door,entrance,exit,gate
نافذه,شباك=window,view,glass
مفتاح=key,lock,access,password
قفل=lock,secure,padlock,private
حمايه,امان,امن=security,shield,protection,safe,secure
درع=shield,protect,security
باسورد,كلمه سر,كلمه مرور=password,key,lock,secure
بصمه=fingerprint,biometric,touch,id
هويه,بطاقه=id,card,identity,badge
جواز,باسبور=passport,travel,id,document
مستخدم,يوزر,شخص,فرد,انسان=user,person,people,profile,account,avatar,human
مستخدمين,ناس,اشخاص,جماعه,فريق=users,people,group,team,community,friends
حساب,بروفايل=account,profile,user,avatar,person
دخول,تسجيل دخول=login,signin,enter,door,key,user
خروج,تسجيل خروج=logout,signout,exit,leave
اضافه,زياده=plus,add,new,create,increase
ناقص=minus,subtract,remove,decrease
حاسبه,اله حاسبه=calculator,math,numbers,calculate
رياضيات=math,calculator,formula,equation,numbers
علوم,علم=science,lab,flask,experiment,atom
كيمياء=chemistry,flask,lab,beaker,molecule
فيزياء=physics,atom,science,magnet,energy
احياء,بيولوجي=biology,dna,cell,science,microscope
ذره=atom,physics,science,molecule
مجهر=microscope,science,lab,biology
تلسكوب=telescope,space,astronomy,star
فضاء,فلك=space,astronaut,galaxy,planet,rocket
مغناطيس=magnet,attraction,physics
بطاريه=battery,power,charge,energy
شاحن,شحن,كهرباء=charge,charger,plug,power,electric,electricity,bolt
طاقه=energy,power,bolt,electric,battery
سلك,كابل=cable,wire,usb,connect,cord
واي فاي,شبكه,انترنت,نت=wifi,network,internet,wireless,signal,connection
سيرفر,خادم=server,database,hosting,rack,data
قاعده بيانات,داتا,بيانات=database,data,storage,server,table
تخزين=cloud,storage,drive,database,disk
رفع,ابلود=upload,arrow,cloud,send
تنزيل,تحميل,داونلود=download,arrow,save,get,install
مزامنه,تحديث,رفرش=refresh,sync,reload,update,rotate,cycle
تراجع,رجوع=undo,back,redo,return,reset
حاسوب,كمبيوتر,لابتوب=computer,laptop,pc,desktop,notebook
ماوس=mouse,cursor,pointer,click
كيبورد=keyboard,type,keys,typing
تابلت,ايباد=tablet,ipad,device,screen
كود,برمجه=code,programming,developer,terminal,script,brackets
خطا,غلط,مشكله=error,warning,alert,problem,exclamation,wrong
تحذير,انذار,خطر=warning,alert,danger,caution,triangle,exclamation
نجاح,صح,تم,تمام,موافق=check,success,done,ok,tick,approve,correct,checkmark
رفض,الغاء,اغلاق,اقفل=close,cancel,x,cross,reject,no,remove
سهم,اسهم=arrow,direction,pointer,navigation,next
يمين=right,arrow,next,forward
يسار=left,arrow,previous,back
اعلي,فوق=up,top,arrow,above
اسفل,تحت=down,bottom,arrow,below
دايره,دائره=circle,round,dot,ring
مربع=square,box,rectangle
مثلث=triangle,shape,warning
نقطه,نقاط=dot,dots,point,more,ellipsis
قائمه جانبيه=menu,hamburger,bars,navigation
تشغيل,بلاي=play,start,run,video,music,triangle
ايقاف,وقف=stop,pause,square,halt
تكرار=repeat,loop,replay,cycle
عشوائي,خلط=shuffle,random,mix
صوت,فوليوم=volume,sound,audio,speaker,loud
كتم,صامت=mute,silent,volume,off,quiet
مكبر صوت,سبيكر=speaker,loudspeaker,megaphone,audio,sound
اعلان,اعلانات,دعايه,ترويج=advertising,ad,marketing,promotion,megaphone,campaign
تسويق=marketing,megaphone,campaign,growth,target
هدف=target,goal,aim,bullseye,dart
كاس,جايزه,بطوله,فوز=trophy,cup,award,winner,champion,prize,medal
ميداليه,وسام=medal,award,badge,winner,rank
شاره,شارة=badge,award,achievement,ribbon,verified
تاج,ملك,ملكه=crown,king,queen,royal,premium
الماس,جوهره=diamond,gem,jewel,premium,crystal
ذهب,دهب=gold,coin,medal,money
فلوس,مال,نقود,كاش=money,cash,coin,dollar,bill,finance,currency,wallet
عمله,عملات=coin,coins,currency,money
دولار=dollar,usd,money,currency
محفظه=wallet,money,cash,purse,pay
بنك=bank,finance,building,money
فيزا,بطاقه ائتمان=credit card,card,payment,visa,bank,pay
دفع,سداد=pay,payment,checkout,card,money,wallet
فاتوره,ايصال=invoice,bill,receipt,payment,document
ضريبه=tax,receipt,percent,calculator
خصم,تخفيض,عرض,نسبه=discount,sale,percent,offer,tag,coupon,deal
كوبون=coupon,discount,voucher,ticket,tag
تذكره=ticket,pass,admission,event
سعر,ثمن,تكلفه=price,tag,cost,label,dollar
متجر,محل,سوق=store,shop,market,shopping,retail
تسوق,شراء=shopping,buy,cart,purchase,bag,basket
عربه تسوق,سله=cart,shopping cart,basket,trolley,checkout,bag
هديه,هدايا=gift,present,box,surprise,birthday,ribbon
صندوق,علبه,طرد,شحنه=box,package,parcel,delivery,shipping,cargo
توصيل,ديليفري=delivery,shipping,truck,package,courier
مخزن,مستودع=warehouse,storage,inventory,box
رسم بياني,احصائيات,تقرير,تقارير=chart,graph,analytics,statistics,report,bar,data,stats
مخطط=chart,pie,graph,diagram
نمو,ارباح,ربح=growth,trending up,profit,increase,chart,rise
خساره,هبوط=decrease,trending down,loss,decline,fall
تحليل,تحليلات=analytics,analysis,insight,chart,magnify
عرض تقديمي,سلايد=presentation,slides,powerpoint,screen,projector
اجتماع,ميتنج=meeting,conference,team,group,call,video
مؤتمر=conference,meeting,event,speaker
وظيفه,شغل,عمل=job,work,briefcase,career,employment
راتب,مرتب=salary,wage,payroll,money,cash
عميل,زبون=customer,client,user,support,person
دعم,مساعده,خدمه عملاء=support,help,customer service,headset,assistance,lifebuoy
سؤال,استفسار=question,help,faq,query,ask,mark
معلومات,معلومه,تفاصيل=info,information,about,details
حب,عشق,غرام=love,heart,romance,valentine,couple,kiss
زواج,عرس,فرح=wedding,marriage,ring,couple,bride,love
خاتم,دبله=ring,wedding,diamond,jewel
عايله,عائله,اسره,عيله=family,parents,kids,home,people,group
اب,بابا=father,dad,man,parent,family
ام,ماما=mother,mom,woman,parent,family
ولد,صبي,رجل,راجل=boy,man,male,person
بنت,فتاه,سيده,امراه=girl,woman,female,lady,person
اصدقاء,صديق,صاحب=friends,friend,buddy,people,social,handshake
مصافحه,صفقه,شراكه=handshake,deal,agreement,partnership
سلام,تحيه,مرحبا=hello,wave,hi,greeting,hand
ابتسامه,ضحك,سعيد=smile,happy,laugh,emoji,face,joy
حزين,زعلان,بكاء=sad,cry,unhappy,tear,face
غضب,غاضب=angry,mad,rage,face
صحه,عافيه=health,wellness,medical,heart,care
طبيب,دكتور=doctor,medical,stethoscope,physician,health
ممرضه,تمريض=nurse,medical,hospital,care
مستشفي,عياده,طوارئ,اسعاف=hospital,clinic,medical,health,emergency,ambulance,cross
دواء,ادويه,علاج,حبوب=medicine,pill,drug,capsule,pharmacy,tablet
صيدليه=pharmacy,medicine,pill,drug,cross
حقنه,تطعيم,لقاح=syringe,injection,vaccine,needle,medical
تحليل دم,فحص,كشف=test,lab,blood,medical,checkup,exam
اشعه=xray,x-ray,scan,radiology,bone
كمامه,ماسك=mask,face mask,covid,medical,protection
فيروس,كورونا,عدوي,ميكروب=virus,covid,germ,bacteria,infection,disease
صابون=soap,wash,clean,hygiene
حمام,دش=bath,shower,bathroom,wash,toilet
مرايه=mirror,reflection,beauty
فرشه,فرشاه=brush,paint,hair,tooth,clean
مكياج,تجميل=makeup,beauty,lipstick,cosmetics,face
عطر,برفان=perfume,fragrance,bottle,scent
ملابس,هدوم,لبس=clothes,clothing,shirt,fashion,wear,dress
قميص,تيشرت=shirt,tshirt,clothes,top
فستان=dress,woman,fashion,clothes
جاكيت,معطف=jacket,coat,clothes,winter
حذاء,جزمه,كوتشي=shoe,shoes,sneaker,boot,footwear
قبعه,طاقيه=hat,cap,fashion
نظاره,نضاره=glasses,sunglasses,eyeglasses,vision
مقص=scissors,cut,tool
دبوس=pin,pushpin,thumbtack,paperclip
مشبك=paperclip,clip,attach,attachment
مسطره=ruler,measure,scale,length
تصميم,ديزاين,جرافيك=design,graphic,creative,pen tool,vector,layout
رسم,ارسم,رسام,فنان=draw,paint,art,artist,palette,brush,pencil
الوان,لون=color,palette,paint,colors,swatches,art
لوحه,فن=painting,art,canvas,frame,gallery,museum
متحف=museum,gallery,art,building,columns
هرم,اهرامات=pyramid,egypt,monument,landmark
مسجد,جامع=mosque,islam,minaret,prayer,religion
كنيسه=church,cross,religion,building
قبله,كعبه=kaaba,qibla,mecca,islam
صلاه,دعاء=prayer,pray,islam,mosque,hands,worship
قران=quran,book,islam,holy,read
رمضان,صيام=ramadan,lantern,crescent,moon,fasting,islam
فانوس=lantern,lamp,ramadan,light
عيد=eid,celebration,gift,festival,holiday
مسبحه,سبحه=prayer beads,tasbih,rosary,islam
علم,رايه=flag,banner,country,pennant
بلد,دوله,وطن=country,flag,nation,globe,map
مدينه=city,town,buildings,skyline,urban
قريه,ريف=village,rural,farm,countryside
مزرعه,زراعه=farm,agriculture,barn,tractor,crop
قمح,محصول=wheat,harvest,crop,grain,farm
عامل,مهندس=worker,engineer,construction,hardhat,helmet
خوذه=helmet,hardhat,safety,construction
شرطه,بوليس=police,officer,badge,law,security
اطفاء,مطافي=fire truck,firefighter,fire,extinguisher,emergency
قانون,محكمه,عدل,محامي=law,legal,court,justice,scale,gavel,lawyer
ميزان=scale,balance,justice,weight
حكومه,وزاره=government,building,official,institution
تصويت,انتخابات=vote,election,ballot,poll,box
استبيان,استطلاع=survey,poll,form,questionnaire,checklist
نموذج,فورم,استماره=form,survey,application,document,clipboard
رقم,ارقام=number,numbers,digit,counter,hash,123
علامه,وسم=tag,label,price,badge,bookmark
نص,كتابه,خط=text,type,font,typography,write,letter
حرف=letter,alphabet,font,text,type
لغه,لغات,ترجمه=language,translate,translation,globe,speak,international
تحدث,كلام,تكلم=speak,talk,voice,chat,speech
راديو=radio,broadcast,antenna,music
بث,مباشر,لايف=live,broadcast,stream,record,video
تسجيل,سجل=record,rec,dot,video,audio
بودكاست=podcast,microphone,audio,broadcast
جريده,صحيفه,اخبار,خبر=newspaper,news,press,article,media
مجله,مقال=magazine,article,blog,news
مدونه=blog,article,post,write
قصه,رواي,حكايه=story,novel,book,tale
شمعه=candle,light,flame,birthday
حفله,احتفال,بارتي,مناسبه=party,celebration,confetti,event,popper,birthday
بالون=balloon,party,celebration,birthday
عيد ميلاد=birthday,cake,party,gift,candle
سحر,ساحر=magic,wand,sparkle,wizard
نرد,زهر,حظ=dice,game,luck,random,casino
ورق لعب,كوتشينه=cards,playing cards,poker,game
لغز,بازل=puzzle,piece,game,jigsaw
دبدوب,دميه=toy,teddy,bear,kids,doll
مظله,شمسيه=umbrella,rain,weather,protection
خيمه,تخييم=tent,camping,camp,outdoor,nature
شاطي,بلاج,ساحل=beach,sand,sea,summer,umbrella
جزيره=island,palm,beach,tropical
نخله,نخيل,تمر,بلح=palm,tree,date,tropical,desert
ممنوع,حظر,منع=forbidden,ban,prohibited,block,no,stop
مراقبه=surveillance,cctv,camera,security,monitor
اخفاء,مخفي=hide,hidden,eye off,invisible
خصوصيه,سريه,خاص=privacy,private,lock,hidden,secret
عام,علني=public,globe,open,world
جديد,حديث=new,fresh,sparkle,star,badge
شايع,ترند,مشهور=trending,popular,hot,fire,top
مفضل,مفضله=favorite,star,heart,like,bookmark
تقييم,تصنيف=rating,star,review,rank,score
لوحه تحكم,داشبورد=dashboard,analytics,panel,chart,gauge,speedometer
سرعه=speed,gauge,speedometer,fast
سريع,عاجل=fast,quick,bolt,flash,lightning,speed
بطيء=slow,turtle,snail,time
وزن,كيلو=weight,scale,kilogram,balance
حجم,مساحه,قياس=size,measure,ruler,scale,resize,expand
تدوير,دوران=rotate,spin,turn,refresh,cycle
قص=crop,cut,trim,scissors
طبقات=layers,stack,layer,design
تخطيط,لايوت=layout,grid,columns,template,design
قالب,تمبلت=template,layout,design,page
صفحه,ويب,موقع الكتروني=page,web,website,browser,globe,www
متصفح,براوزر=browser,web,internet,chrome,window
تطبيق,تطبيقات=app,application,mobile,apps,grid,store
خطه,استراتيجيه=plan,strategy,roadmap,chess,flow
تدفق,فلو=flowchart,flow,diagram,workflow,sitemap
فرع=branch,fork,git,tree,split,merge
دمج=merge,combine,git,join
متصل=online,connected,wifi,link,plug
انتظار,تحميل جاري=loading,spinner,wait,progress,hourglass
ساعه رمليه=hourglass,time,wait,sand,timer
تقدم=progress,bar,loading,percent,meter
اكتمال=complete,done,finish,check,flag
بدايه,ابدا=start,begin,play,flag,rocket
نهايه,انهاء=end,finish,stop,flag,checkered
جهاز,اجهزه,معدات,اله=device,devices,machine,equipment,gadget,hardware
روبوت,ذكاء اصطناعي,ذكاء,اصطناعي=robot,ai,bot,artificial intelligence,assistant,chip
شريحه,معالج=chip,processor,cpu,microchip,hardware
قرص,هارد=disk,hard drive,cd,dvd,storage,disc
فلاشه=usb,flash drive,storage,stick
ثلاثي الابعاد,ثري دي=3d,cube,model,dimension,volume
واقع افتراضي=vr,virtual reality,headset,3d,metaverse
درون=drone,quadcopter,fly,camera
تدوير,ريسايكل=recycle,recycling,eco,environment,green,bin
بيئه,ايكو=eco,environment,green,nature,leaf,earth
تلوث,نفايات=pollution,waste,smoke,factory,trash
شمسيه طاقه,طاقه شمسيه=solar,sun,energy,panel,renewable
نفط,بترول,زيت=oil,petroleum,barrel,fuel,drop
غاز=gas,cylinder,fuel,flame
حنفيه,صنبور=tap,faucet,water,sink,plumbing
ماسوره,سباكه=plumbing,pipe,plumber,wrench,water
نجار,خشب=carpenter,wood,saw,hammer,woodwork
سلم=ladder,stairs,steps,climb
حبل=rope,knot,tie,cord
سلسله=chain,link,necklace
كنز=treasure,chest,gold,map
قلعه=castle,fort,tower,medieval
سيف=sword,weapon,knight,blade
قوس=bow,arrow,archery,weapon
حرب,عسكري,جيش=military,army,war,soldier,tank,helmet
تاكسي=taxi,cab,car,ride
موقف,جراج=parking,garage,car
طريق,شارع=road,street,highway,way,path
جسر,كوبري=bridge,road,river,structure
ميناء=port,harbor,ship,dock,anchor
مرساه=anchor,ship,sea,marine
منطاد=hot air balloon,balloon,travel,fly
مروحيه=helicopter,fly,aircraft,chopper
محرك,موتور=engine,motor,car,gear,cog
جوده,معيار=quality,standard,badge,check
ضمان,كفاله=warranty,guarantee,certificate,shield,check
ثقه,موثوق,توثيق,تحقق=trust,verified,badge,shield,check
البوم=album,photo,gallery,pictures
برواز=frame,picture,photo,border
ملصق,ستيكر=sticker,label,emoji,tag
ايموجي=emoji,smiley,face,emoticon
تصفيق=clap,applause,hands,bravo
قبضه=fist,punch,power,hand
شكرا,امتنان=thanks,thank you,gratitude,heart,hands
يوجا,تامل=meditation,yoga,zen,lotus,relax
مساج,تدليك=spa,massage,relax,stone,lotus
حلاق,صالون=barber,salon,hair,scissors,haircut
لحيه,ذقن=beard,face,man,barber
مجوهرات,قلاده=necklace,jewelry,pendant,chain
سوار,اسوره=bracelet,jewelry,wrist
صبار=cactus,plant,desert
نعناع=mint,herb,leaf,tea
زيتون=olive,oil,food,tree
فول,حمص,عدس=beans,legumes,lentil,chickpea,food
مكرونه,باستا=pasta,spaghetti,noodles,food
دونات=donut,doughnut,dessert,sweet
حلوي,مصاصه=candy,lollipop,sweet,dessert
مكسرات=nuts,peanut,snack,almond
اناناس=pineapple,fruit,tropical
مانجو,مانجا=mango,fruit,tropical
كمثري=pear,fruit
كرز=cherry,fruit
رمان=pomegranate,fruit
فطر,مشروم=mushroom,vegetable,fungus

`;

/** English headwords to their own extra search words. */
const EN = `

stomach=belly,abdomen,gut,digest,organ
car=vehicle,auto,automobile,taxi
phone=mobile,smartphone,telephone,call
money=cash,coin,dollar,currency,wallet
home=house,building
picture=image,photo,gallery
delete=trash,remove,bin
setting=settings,gear,cog
user=person,profile,avatar
doctor=medical,health,stethoscope
kid=child,baby
book=books,library,read
buy=shopping,cart,purchase
film=movie,cinema,video
song=music,audio,note
falcon=bird,hawk,eagle
quran=book,islam,holy,mosque
zebra=animal,horse
xylophone=music,instrument
lion=animal,cat
whale=fish,sea,animal

`;

export interface IconRow {
  id: number;
  name: string;
  set_key: string;
  style: string;
  tags_ar: string;
  tags_en: string;
  svg: string | null;
  png_url: string | null;
  /** Only present on hits from the static index. */
  svg_url?: string;
}

interface StaticRow {
  /** name */
  n: string;
  /** set_key */
  s: string;
  /** style */
  t: string;
  /** url */
  u: string;
  /** keyword haystack, already space padded */
  k: string;
}

type Dict = Map<string, string[]>;

function parse(src: string): Dict {
  const map: Dict = new Map();
  for (const line of src.split("\n")) {
    const i = line.indexOf("=");
    if (i < 1) continue;
    const keys = line
      .slice(0, i)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const vals = line
      .slice(i + 1)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const k of keys) map.set(k, [...(map.get(k) ?? []), ...vals]);
  }
  return map;
}

const AR_MAP = parse(AR);
const EN_MAP = parse(EN);

/**
 * Every form of an Arabic word worth trying: the word itself, the same word
 * without its article or prefix, without a common plural or possessive suffix,
 * and with or without the final ه. Arabic search has no stemmer here, so this
 * is the stand-in.
 */
function arForms(t: string): string[] {
  const out = new Set<string>([t]);
  const bare = t.replace(/^(وال|بال|كال|فال|لل|ال)/, "");
  out.add(bare);
  for (const suffix of ["ات", "ين", "ون", "ان", "ه", "ي", "ها", "هم"]) {
    if (bare.length > 3 && bare.endsWith(suffix)) out.add(bare.slice(0, -suffix.length));
  }
  if (bare.length > 2 && !bare.endsWith("ه")) out.add(bare + "ه");
  if (bare.endsWith("ه")) out.add(bare.slice(0, -1));
  return [...out].filter((s) => s.length >= 2);
}

function hasPhrase(p: string): boolean {
  return AR_MAP.has(p);
}

/** Alternatives (search words) for one query token. Includes the token itself. */
function expandToken(t: string): { ar: string[]; en: string[] } {
  if (/[\u0600-\u06ff]/.test(t)) {
    const forms = arForms(t);
    const en = new Set<string>();
    for (const f of forms) for (const e of AR_MAP.get(f) ?? []) en.add(e);
    return { ar: forms, en: [...en].filter((e) => e.length >= 2) };
  }
  const w = t.toLowerCase();
  const singular = w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w;
  const en = new Set<string>([w, singular]);
  for (const k of [w, singular]) for (const e of EN_MAP.get(k) ?? []) en.add(e);
  return { ar: [], en: [...en] };
}

/** Words that describe the page rather than the picture. */
const STOP = new Set([
  "png",
  "svg",
  "icon",
  "icons",
  "ايقونه",
  "ايقونات",
  "ايقونة",
  "أيقونة",
  "أيقونات",
  "صوره",
  "صور",
  "تحميل",
]);

/** Fold Arabic spelling variants so a query matches the tags as stored. */
function normAr(s: string): string {
  return s
    .replace(/[\u064b-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

/** Featured 3D icons, by name. */
const F3D = [
  "house",
  "laptop",
  "camera",
  "light-bulb",
  "rocket",
  "trophy",
  "gift",
  "shopping-cart",
  "credit-card",
  "calendar",
  "alarm-clock",
  "books",
  "briefcase",
  "bar-chart",
  "globe-showing-europe-africa",
  "locked",
  "key",
  "bell",
  "speech-balloon",
  "telephone",
  "envelope",

  "gear",
  "paintbrush",
  "artist-palette",
  "video-camera",
  "headphones",
  "musical-note",
  "money-bag",
  "shopping-bags",
  "graduation-cap",
  "mobile-phone",
  "desktop-computer",
  "pencil",
  "bookmark",
  "star",
  "red-heart",
  "fire",
  "trophy",
  "megaphone",
];

/** Featured line/duotone/filled icons, by name, from lucide and phosphor. */
const FOTHER = [
  "home",
  "user",
  "users",
  "mail",
  "phone",
  "camera",
  "image",
  "heart",
  "star",
  "shopping-cart",
  "calendar",
  "clock",
  "map-pin",
  "settings",
  "download",
  "upload",
  "lock",
  "bell",
  "message-circle",
  "play",
  "music",
  "video",
  "cloud",
  "book",
  "briefcase",
  "chart-bar",
  "credit-card",
  "gift",
  "globe",
  "bookmark",
  "palette",
  "pen-tool",
  "layers",
  "layout",
  "code",
  "smartphone",
  "monitor",
  "wifi",
  "share",
  "link",
  "folder",
  "file-text",
  "trending-up",
  "shield",
  "award",
  "sun",
  "moon",
];

/** Interface furniture that would otherwise fill a real search with noise. */
const JUNK = [
  "x",
  "close",
  "plus",
  "minus",
  "check",
  "dots",
  "arrow",
  "chevron",
  "caret",
  "menu",
  "more",
  "circle",
  "square",
  "dot",
  "slash",
  "line",
  "back",
  "next",
  "prev",
  "up",
  "down",
  "left",
  "right",
];

const COLS = "id,name,set_key,style,tags_ar,tags_en,svg,png_url";
const FEATURED_TTL_MS = 10 * 60_000;
const PAGE_SIZE = 60;

let featCache: { at: number; rows: IconRow[] } | null = null;

/**
 * The featured strip: brand marks first, then a fixed-seed shuffle of the
 * curated 3D and line names, to sixty icons. Cached for ten minutes per worker.
 */
async function loadFeatured(db: any): Promise<IconRow[]> {
  if (featCache && Date.now() - featCache.at < FEATURED_TTL_MS) return featCache.rows;

  const [a, b] = await Promise.all([
    db
      .from("icons")
      .select(COLS)
      .eq("style", "3d")
      .in("name", F3D)
      .order("id", { ascending: true })
      .limit(200),
    db
      .from("icons")
      .select(COLS)
      .in("style", ["line", "duotone", "filled"])
      .in("set_key", ["lucide", "phosphor"])
      .in("name", FOTHER)
      .order("id", { ascending: true })
      .limit(400),
  ]);

  const pick = (rows: IconRow[] | null, names: string[], max: number): IconRow[] => {
    const seen = new Set<string>();
    const out: IconRow[] = [];
    for (const n of names) {
      const r = (rows ?? []).find((x) => x.name === n && !seen.has(n));
      if (r) {
        seen.add(n);
        out.push(r);
      }
      if (out.length >= max) break;
    }
    return out;
  };

  const SOCIAL = [
    "facebook",
    "youtube",
    "instagram",
    "whatsapp",
    "tiktok",
    "x",
    "telegram",
    "snapchat",
    "pinterest",
    "messenger",
    "spotify",
    "discord",
    "github",
    "netflix",
    "google",
    "threads",
  ];
  let social: IconRow[] = [];
  try {
    const sr = await db
      .from("icons")
      .select(COLS)
      .eq("set_key", "simple-icons")
      .in("name", SOCIAL)
      .limit(100);
    social = SOCIAL.map((n) => (sr.data ?? []).find((x: IconRow) => x.name === n)).filter(
      Boolean,
    ) as IconRow[];
  } catch {
    // A missing brand set is not fatal: the strip simply has fewer icons.
  }

  const three = pick(a.data ?? [], F3D, 28);
  const other = pick(b.data ?? [], FOTHER, 32);

  const rows: IconRow[] = [];
  const mix = [...three, ...other];

  // Fixed seed: the strip must look the same on every request and every worker.
  let seed = 20260;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = mix.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [mix[i], mix[j]] = [mix[j], mix[i]];
  }

  rows.push(...social, ...mix.slice(0, 60 - social.length));
  if (rows.length) featCache = { at: Date.now(), rows };
  return rows;
}

/** Static-index shards, by bucket number, kept for the life of the worker. */
const SHARDS = new Map<string, StaticRow[]>();

function bucket(w: string): number {
  let x = 5381;
  for (let i = 0; i < w.length; i++) x = (x * 33 + w.charCodeAt(i)) % 4294967296;
  return x % 256;
}

/**
 * Load one shard of the prebuilt index. The ASSETS binding is the Worker way to
 * read a static file; the plain fetch is the fallback when running outside a
 * Worker (tests, dev server).
 */
async function loadShard(origin: string, ch: string): Promise<StaticRow[]> {
  const hit = SHARDS.get(ch);
  if (hit) return hit;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let r: Response;
      try {
        const spec = "cloudflare:workers";
        const { env } = (await import(/* @vite-ignore */ spec)) as {
          env: { ASSETS: { fetch(req: Request): Promise<Response> } };
        };
        r = await env.ASSETS.fetch(new Request(`${origin}/icons-ext/ix3/${ch}.json`));
      } catch {
        r = await fetch(`${origin}/icons-ext/ix3/${ch}.json`);
      }
      if (!r.ok) {
        await r.arrayBuffer().catch(() => null);
        continue;
      }
      const raw = (await r.json()) as [string, string, string, string, string][];
      const rows: StaticRow[] = raw.map((a) => ({ n: a[0], s: a[1], t: a[2], u: a[3], k: " " + a[4] + " " }));
      SHARDS.set(ch, rows);
      return rows;
    } catch {
      // Try once more, then give up and let the database answer alone.
    }
  }
  return [];
}

const sing = (w: string): string => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);

/**
 * Hits from the static index. Each token's English alternatives pick the
 * shards to read; a candidate must match every token, and a name match beats a
 * keyword match. At most ten results per set, so one library cannot flood the page.
 */
async function staticHits(tokens: string[], style: string, max: number): Promise<IconRow[]> {
  if (!tokens.length) return [];

  const exs = tokens.map((t) => expandToken(t).en.slice(0, 6));

  let origin = "";
  try {
    origin = new URL(getRequest()?.url ?? "").origin;
  } catch {
    return [];
  }

  const letters = new Set<string>();
  for (const en of exs) for (const e of en) letters.add(String(bucket(sing(e.split(" ")[0]))));

  const shards: StaticRow[][] = [];
  const ls = [...letters];
  for (let i = 0; i < ls.length; i += 3) {
    shards.push(...(await Promise.all(ls.slice(i, i + 3).map((c) => loadShard(origin, c)))));
  }

  const pool = new Map<string, StaticRow>();
  for (const sh of shards) for (const x of sh) pool.set(x.u, x);

  const out: { it: StaticRow; sc: number }[] = [];
  for (const x of pool.values()) {
    if (style !== "all" && x.t !== style) continue;
    let tot = 0;
    for (const en of exs) {
      let best = 0;
      en.forEach((e, i) => {
        // An alternative that is itself a phrase must match word for word.
        if (
          e.split(" ").every((q) => x.k.includes(" " + q + " ") || x.k.includes(" " + q + "s "))
        ) {
          best = Math.max(best, 100 - i * 8 + (x.n === e || x.n.split("-").includes(e) ? 15 : 0));
        }
      });
      if (!best) {
        tot = 0;
        break;
      }
      tot += best;
    }
    if (tot) out.push({ it: x, sc: tot - x.n.length * 0.1 });
  }

  out.sort((a, b) => b.sc - a.sc);

  const per: Record<string, number> = {};
  const seenName = new Set<string>();
  const pick: { it: StaticRow; sc: number }[] = [];
  for (const o of out) {
    const key = o.it.s + ":" + o.it.n;
    if (seenName.has(key)) continue;
    seenName.add(key);
    per[o.it.s] = (per[o.it.s] ?? 0) + 1;
    if (per[o.it.s] <= 10) pick.push(o);
    if (pick.length >= max) break;
  }

  // Negative ids keep these apart from database rows; the magnitude carries the
  // hash of the url so the id is stable for a given icon.
  return pick.map(({ it }, i) => ({
    id: -(i + 1) - Math.abs(hash(it.u)) * 100,
    name: it.n,
    set_key: it.s,
    style: it.t,
    tags_ar: "",
    tags_en: it.k.trim(),
    svg: null,
    png_url: null,
    svg_url: it.u,
  }));
}

function hash(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return h;
}

const Input = z.object({
  q: z.string().max(80).default(""),
  style: z.string().max(20).default("all"),
  page: z.number().int().min(1).max(2000).default(1),
});

export const searchIcons = createServerFn({ method: "GET" })
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data }) => {
    // Imported inside the handler so the service-role client stays off the client.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const pageSize = PAGE_SIZE;

    // Four tokens at most; the rest of a long query is noise.
    const rawTokens = normAr(data.q)
      .split(/[^a-z0-9\u0600-\u06ff]+/)
      .filter((t) => t && !STOP.has(t))
      .slice(0, 4);
    const phrase = rawTokens.join(" ");
    // "عيد ميلاد" is one headword in the dictionary, so keep it whole.
    const tokens = rawTokens.length > 1 && hasPhrase(phrase) ? [phrase] : rawTokens;

    const quote = (v: string) => '"' + v.replace(/["\\]/g, "") + '"';

    let loose = false;
    let prio = false;

    /**
     * Build the `or` alternatives for one token. A prefix match is the loose
     * fallback used when the strict query found nothing.
     */
    const altsFor = (t: string, isLoose: boolean): string[] => {
      const ex = expandToken(t);
      const alts: string[] = [];
      if (isLoose) {
        const pre = t.slice(0, /[\u0600-\u06ff]/.test(t) ? 3 : 4);
        if (pre.length >= 3) alts.push(`search_text.ilike.${quote("%" + pre + "%")}`);
      } else {
        for (const a of prio ? ex.ar.slice(0, 3) : ex.ar) {
          alts.push(
            `search_text.ilike.${quote(a + " %")}`,
            `search_text.ilike.${quote("% " + a + " %")}`,
            `search_text.ilike.${quote("% " + a)}`,
            `search_text.eq.${quote(a)}`,
          );
        }
        for (const e of prio ? ex.en.slice(0, 4) : ex.en) {
          // Short words get plural forms too; long ones are matched as prefixes.
          const forms = e.length <= 4 ? [e, e + "s"] : null;
          if (forms) {
            for (const f of forms) {
              alts.push(
                `search_text.ilike.${quote(f + " %")}`,
                `search_text.ilike.${quote("% " + f + " %")}`,
                `search_text.ilike.${quote("% " + f)}`,
                `search_text.eq.${quote(f)}`,
              );
            }
          } else {
            alts.push(`search_text.ilike.${quote(e + "%")}`, `search_text.ilike.${quote("% " + e + "%")}`);
          }
        }
      }
      return alts.slice(0, 90);
    };

    const apply = (qb: any, withStyle: boolean): any => {
      for (const t of tokens) {
        const alts = altsFor(t, loose);
        if (alts.length) qb = qb.or(alts.join(","));
      }
      if (withStyle && data.style !== "all") qb = qb.eq("style", data.style);
      if (withStyle && curated) {
        if (featIds.length) qb = qb.not("id", "in", `(${featIds.join(",")})`);
        for (const j of JUNK) qb = qb.not("name", "eq", j);
      }
      return qb;
    };

    const curated = !tokens.length && data.style === "all";
    const feat = curated ? await loadFeatured(db).catch(() => [] as IconRow[]) : [];
    const C = Math.min(feat.length, pageSize);
    const featIds = feat.map((f) => f.id);

    const sHits = await staticHits(tokens, data.style, 24);
    const Cs = sHits.length;

    // Static and featured rows come out of the same first page, so the database
    // range shifts back by however many of them there are.
    const from = Cs
      ? data.page === 1
        ? 0
        : pageSize - Cs + (data.page - 2) * pageSize
      : curated && C
        ? data.page === 1
          ? 0
          : pageSize - C + (data.page - 2) * pageSize
        : (data.page - 1) * pageSize;
    const to =
      Cs && data.page === 1
        ? pageSize - Cs - 1
        : curated && C && data.page === 1
          ? pageSize - C - 1
          : from + pageSize - 1;

    const STYLES = ["line", "filled", "duotone", "pixel", "color", "flat", "3d"];

    const run = () =>
      Promise.all([
        apply(db.from("icons").select(COLS, { count: "exact" }), true)
          .order("name_len", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to),
        Promise.all(
          STYLES.map(async (s) => {
            const res = await apply(
              db.from("icons").select("id", { count: "exact", head: true }),
              false,
            ).eq("style", s);
            return [s, res.count ?? 0] as [string, number];
          }),
        ),
      ]);

    let [rows, styleRows] = await run();

    // Nothing strict: widen every token to a prefix and try once more.
    if (tokens.length && !rows.error && (rows.count ?? 0) === 0) {
      loose = true;
      [rows, styleRows] = await run();
    }

    if (rows.error) throw new Error("icons unavailable");

    /**
     * Re-rank the first pages of a real search in memory: a name match beats a
     * tag match, an earlier alternative beats a later one, and an exact Arabic
     * headword beats a derived form. Only the first twelve pages, and only when
     * the database already found something.
     */
    if (tokens.length && !curated && data.page <= 12 && (rows.count ?? 0) > 0) {
      try {
        const sel = "id,name,set_key,style,tags_ar,tags_en,search_text";

        // First pass: name-ish matches, capped. Second: the ordered page pool.
        prio = true;
        const pq = apply(db.from("icons").select(sel), true).limit(400);
        prio = false;
        const bq = apply(db.from("icons").select(sel), true)
          .order("name_len", { ascending: true })
          .order("id", { ascending: true })
          .limit(500);

        const [pr, br] = await Promise.all([pq, bq]);
        const seen = new Map<number, any>();
        for (const r of [...(pr.data ?? []), ...(br.data ?? [])]) if (!seen.has(r.id)) seen.set(r.id, r);

        const tk = tokens.map((t) => {
          const ex = expandToken(t);
          return {
            ar: ex.ar,
            en: loose ? [] : ex.en,
            pre: t.slice(0, /[\u0600-\u06ff]/.test(t) ? 3 : 4),
          };
        });

        const score = (r: any): number => {
          const nameW = String(r.name)
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter(Boolean);
          const words = String(r.search_text || "")
            .toLowerCase()
            .split(" ");
          let tot = 0;
          for (const k of tk) {
            let best = 0;
            k.ar.forEach((a, i) => {
              if (words.includes(a)) best = Math.max(best, 95 - i);
            });
            k.en.forEach((e, i) => {
              const w = Math.max(0, 80 - i * 7);
              if (nameW.includes(e) || nameW.includes(e + "s")) best = Math.max(best, w + 20);
              else if (words.includes(e) || words.includes(e + "s")) best = Math.max(best, w);
              else if (nameW.some((n) => n.startsWith(e))) best = Math.max(best, w - 25);
              else if (words.some((x) => x.startsWith(e))) best = Math.max(best, w - 40);
            });
            if (!best && words.some((x) => x.startsWith(k.pre))) best = 10;
            tot += best;
          }
          return tot - String(r.name).length * 0.05;
        };

        const ranked = [...seen.values()].sort((a, b) => score(b) - score(a));
        if (from < ranked.length) {
          const ids = ranked.slice(from, to + 1).map((r) => r.id);
          const full = await db.from("icons").select(COLS).in("id", ids);
          if (!full.error) {
            const byId = new Map<number, IconRow>((full.data ?? []).map((r: IconRow) => [r.id, r]));
            rows = { ...rows, data: ids.map((i: number) => byId.get(i)).filter(Boolean) };
          }
        }
      } catch {
        // Ranking is an improvement, not a requirement: the database order stands.
      }
    }

    const items: IconRow[] =
      Cs && data.page === 1
        ? [...sHits, ...(rows.data ?? [])]
        : curated && C && data.page === 1
          ? [...feat.slice(0, C), ...(rows.data ?? [])]
          : (rows.data ?? []);

    // Record a search that found nothing, for the admin console's gap list.
    if (tokens.length && data.page === 1 && data.style === "all" && items.length === 0) {
      try {
        await db.rpc("log_zero_search", { p_q: rawTokens.join(" ") });
      } catch {
        // Logging must never fail the search.
      }
    }

    return {
      items,
      total: (rows.count ?? 0) + (curated ? C : 0) + Cs,
      pageSize,
      styles: Object.fromEntries(styleRows) as Record<string, number>,
    };
  });
