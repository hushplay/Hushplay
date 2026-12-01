require 'json'
Dir.chdir(File.expand_path('../extension/rules', __dir__))
types=%w[sub_frame script image stylesheet font object xmlhttprequest ping media websocket other]
yt=%w[youtube.com youtube-nocookie.com]
y=[]
add=->(pri,act,cond){ y << {id:y.size+1,priority:pri,action:{type:act},condition:cond} }
add.(1,'block',{requestDomains:%w[doubleclick.net googleadservices.com googlesyndication.com adservice.google.com],initiatorDomains:yt,resourceTypes:types})
%w[||youtube.com/pagead/ ||youtube.com/api/stats/ads ||youtube.com/ptracking ||youtube.com/get_midroll_ ||google.com/pagead/ ||youtube.com/youtubei/v1/player/ad_break ||youtube-nocookie.com/pagead/ ||youtube-nocookie.com/api/stats/ads].each{|f| add.(1,'block',{urlFilter:f,initiatorDomains:yt,resourceTypes:types})}
# YouTube checks that this file loads; letting it through avoids a needless detection.
add.(2,'allow',{urlFilter:'||static.doubleclick.net/instream/ad_status.js',initiatorDomains:yt,resourceTypes:['script']})
File.write('youtube.json',JSON.pretty_generate(y))
ads=%w[doubleclick.net googlesyndication.com googleadservices.com adnxs.com adsrvr.org amazon-adsystem.com criteo.com criteo.net taboola.com outbrain.com pubmatic.com rubiconproject.com openx.net casalemedia.com smartadserver.com 3lift.com media.net sharethrough.com teads.tv yieldmo.com indexww.com bidswitch.net adform.net moatads.com adcolony.com applovin.com mgid.com revcontent.com zedo.com undertone.com gumgum.com sovrn.com lijit.com]
trk=%w[google-analytics.com scorecardresearch.com quantserve.com hotjar.com mixpanel.com fullstory.com mouseflow.com crazyegg.com chartbeat.com bluekai.com demdex.net krxd.net exelator.com agkn.com rlcdn.com tapad.com crwdcntrl.net everesttech.net eyeota.net bounceexchange.com clarity.ms adsymptotic.com id5-sync.com liadm.com]
mal=%w[popads.net popcash.net propellerads.com adsterra.com onclickads.net onclkds.com clickadu.com hilltopads.net exoclick.com exosrv.com juicyads.com trafficjunky.net adcash.com popmyads.com coinhive.com coin-hive.com]
rule=->(id,d){ {id:id,priority:1,action:{type:'block'},condition:{requestDomains:d,domainType:'thirdParty',resourceTypes:types}} }
File.write('trackers.json',JSON.pretty_generate([rule.(1,ads),rule.(2,trk),rule.(3,mal)]))
