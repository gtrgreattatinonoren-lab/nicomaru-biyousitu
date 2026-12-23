BPM,PH=120.0,0.0   # from beat.py: tempo, time of the first beat
END=6.0            # the logo starts here = song length - 5.5
# (start sec, "clip.shot", in sec, speed (None = stretch to fill), zoom from, zoom to, pan x, pan y (-1..1), options)
# options: pulse (zoom on the bar), flash 0-1 (white cut), fi / fo (fade from / to black, sec), wo (white-out, sec),
#          sat (saturation), gain (r,g,b), rev (tape rewind; use speed .9-1.5)
SHOTS=[
(0,"m1.1",0,None,1.0,1.06,0,0,{"fi":1.5}),
(3,"m1.2",0,None,1.0,1.05,0,0,{"pulse":1,"flash":.3,"wo":.8}),
]
