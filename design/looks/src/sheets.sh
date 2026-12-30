. ./env.sh; cd $LOOKTMP/$1; n(){ o=$1; shift; blender -b --python $SRC/sheet.py -- ../s-$o.jpg 2 960 402 "$@" | grep -i error; }
n 1 mood-a.jpg mood-b.jpg mood-c.jpg mood-d.jpg moonh-10.jpg moonh-25.jpg moonh-45.jpg moond-side.jpg
n 2 moond-behind.jpg cliffmoon-dec.jpg cliffmoon-south.jpg ratio-moon.jpg ratio-even.jpg ratio-lamps.jpg expo-minus1.jpg expo-plus1.jpg
n 3 real-a.jpg real-b.jpg real-c.jpg storm-a.jpg storm-b.jpg storm-c.jpg rain-a.jpg rain-b.jpg
n 4 rain-c.jpg mist-05.jpg mist-15.jpg light-b.jpg light-c.jpg gust-a.jpg gust-b.jpg halo.jpg
