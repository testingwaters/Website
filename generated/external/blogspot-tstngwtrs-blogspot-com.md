# Hywe Syntax as main Interface along with Slider Interface at bottom (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters
Below is the code in main.fs that includes both interfaces module Hywe.Client.Main open Elmish open Bolero open Bolero.Html open Hexel open Coxel open Shape open Bridge open Parse type Model = { shp1 : int sqn1 : int scl1 : int cxl0001 : int cxl0002 : int cxl0…
- **Published:** 2024-07-29
- **Post:** https://tstngwtrs.blogspot.com/2024/07/hywe-syntax-as-main-interface-along.html

---

# Prototype final (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters
module Hexel = /// < summary > Hexel is a location representing an irregular hexagonal module. /// Collections of hexels in a hexagonal grid form Coxels. /// A hexel can have a maximum of six neighbouring/adjacent hexels. /// All neighbouring hexels share at l…
- **Published:** 2024-03-28
- **Post:** https://tstngwtrs.blogspot.com/2024/03/prototype-final.html

---

# Clusters with Labels (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bolero, computational design, f#, spaceplanning, visual studio, webassembly
All known issues with clusters addressed in the current version. Hexel.fsx module Hexel [< Struct >] type Hxl = | OG of int * int [< Struct >] type Sqn = // Vertical,Horizontal,Clockwise,Anticlockwise,North,South,East,West | VCEE | VAEE | VCSE | VASE | VCSW | …
- **Published:** 2023-08-13
- **Post:** https://tstngwtrs.blogspot.com/2023/08/clusters-with-labels.html

---

# Introducing a Slider (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bolero, f#, spaceplanning, webassembly
The slider required additions to index.css /* Numeric Slider */ .slider { - webkit - appearance : none ; width : 100 % ; height : 4px ; border - radius : 2px ; background : # d3d3d3 ; outline : none ; opacity : 0 . 9 ; - webkit - transition : . 2s ; transition…
- **Published:** 2022-08-18
- **Post:** https://tstngwtrs.blogspot.com/2022/08/introducing-slider.html

---

# Multiple instances by translation in SVG (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bolero, f#, spaceplanning, webassembly
Besides polygons replacing circles, a different approach to repetition module Hyve.Client.Main open Elmish open Bolero open Bolero.Html open Hexel type svC = Template < """ <polygon points="0,0,-10,10,-10,20,0,30,10,20,10,10" fill="blue" stroke="blue" transfor…
- **Published:** 2022-08-16
- **Post:** https://tstngwtrs.blogspot.com/2022/08/multiple-instances-by-translation-in-svg.html

---

# Multiple SVG Circles (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bolero, f#, spaceplanning, webassembly
Creating multiple circles of constant radius at multiple points Functions defined in Hexel.fs referenced for placement coordinates module Hyve.Client.Main open Elmish open Bolero open Bolero.Html open Hexel type svC = Template < """ <circle cx="${cx}" cy="${cy…
- **Published:** 2022-08-16
- **Post:** https://tstngwtrs.blogspot.com/2022/08/multiple-svg-circles.html

---

# Two approaches to creating SVG Circle using Bolero (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bolero, f#, visual studio
Creating an svg circle first by creating a custom HTML element and custom attributes and then by using a HTML template. Also added a counter to control the radius. Same project as earlier post with alterations made only to Main.fs module Hyve.Client.Main open …
- **Published:** 2022-08-07
- **Post:** https://tstngwtrs.blogspot.com/2022/08/animating-svg-circle.html

---

# Create Scalable Vector Graphics (SVG) in Bolero (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bolero, f#, visual studio
Create a minimal Bolero project >dotnet new -o <project name> --minimal=true --server=false --pwa=true Open the solution using Visual Studio module Hyve.Client.Main open Elmish open Bolero open Bolero.Html type Model = { x : string } let initModel = { x = "" }…
- **Published:** 2022-08-07
- **Post:** https://tstngwtrs.blogspot.com/2022/08/svg-on-bolero.html

---

# Deploy Bolero to Github Pages (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bolero, f#, github pages, visual studio
Launch Visual Studio and choose Create a New Project Select the Bolero Hosted Application template Provide Project Name For client hosted application leave only html checked ... and click Create Click on the Play button to Debug and launch the web browser In C…
- **Published:** 2022-08-03
- **Post:** https://tstngwtrs.blogspot.com/2022/08/deploy-bolero-to-github-pages.html

---

# Area map (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters
Given a list of Room Areas, the extent of the square represent the total area of all rooms, while the sub-divisions represent the individual rooms. a is a list of specified Room areas sq01 = Math . Sqrt ( Math . Sum (a)); A list of room areas is represented gr…
- **Published:** 2018-02-17
- **Post:** https://tstngwtrs.blogspot.com/2018/02/area-map.html

---

# Grouping Curves (Design Script) (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters
Grouping a list of shuffled curves into closed or open loops. The process, in brief .... Checking for geometric intersections is avoided. First pair curves that share a vertex to form groups Curves are added if they share common start or end point. More curves…
- **Published:** 2017-09-29
- **Post:** https://tstngwtrs.blogspot.com/2017/09/grouping-curves-design-script.html

---

# Geomertic Pattern (Design Script) (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters
//Length of smallest side side = 1 ; //Number of modules (X) nx = 8 ; //Number of modules (Y) ny = 8 ; //The module is a square with an inscribed regular Octagon and another smaller Octagon within //The dimension of the square side is equal to twice the Apothe…
- **Published:** 2017-08-04
- **Post:** https://tstngwtrs.blogspot.com/2017/08/geomertic-pattern-design-script.html

---

# National War Museum, India (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, design competition, india, national war museuml
The Government of India has sanctioned the construction of Indian National War Museum in New Delhi. The Museum will come up in the Princess Park in the Lutyens Zone near India Gate. The Global Architectural Competition for the National War Museum will be condu…
- **Published:** 2016-11-19
- **Post:** https://tstngwtrs.blogspot.com/2016/11/national-war-museuml-india.html

---

# National War Memorial, India (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, design competition, india, national war memorial
The Ministry of Defence, Government of India has conceived a National Memorial in order to honour the memory of all soldiers and their sacrifice. The selected site is located in the heart of New Delhi, within the C-Hexagon of New Delhi and lies in the close vi…
- **Published:** 2016-11-06
- **Post:** https://tstngwtrs.blogspot.com/2016/11/national-war-memorial-india_6.html

---

# Orange County Crime Victims’ Memorial (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, design competition, memorial, orange county
“Victims of crime are other people, not me, not people I love or know. Right?” “Maybe.” “Then, how am I to empathize with a Crime Victims’ Memorial” “Alright, let’s commit a crime that affects you and me and make us victims too.” “Genocide?” “Obviously not. We…
- **Published:** 2016-06-13
- **Post:** https://tstngwtrs.blogspot.com/2016/06/orange-county-crime-victims-memorial.html

---

# Bamiyan Cultural Center (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, bamiyan budha, computational design, design competition, design script
On entering the Bamiyan Cultural Center premises, one is offered a breathtaking view over the vast valley and some of the remains of an ancient multi-cultural past along the Silk Road. The vantage the site affords is further enhanced by the proposed landscapin…
- **Published:** 2015-06-15
- **Post:** https://tstngwtrs.blogspot.com/2015/06/bamiyan-cultural-center.html

---

# Topography Gradient Analysis (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, design script, dynamo, gradient analysis, topography
Analyzing the gradient of topography by assigning colors depending on the gradient of a cell. Steep being red and shallow being green. TopoMesh=TopoRev. Mesh ; TopoVer=TopoMesh. VertexPositions ; TopoInd=TopoMesh. FaceIndices ; MesVerA= List . GetItemAtIndex (…
- **Published:** 2015-06-15
- **Post:** https://tstngwtrs.blogspot.com/2015/06/topography-gradient-analysis.html

---

# Bauhaus Museum Dessau (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, bauhaus, bim, competition, design script, dessau, dynamo
The proposed design of a museum building commemorating the centenary of the Bauhaus has two primary objectives. Create a physical manifestation of the idea of Bauhaus for the 21st century Contribute to urban repair in a fundamental area of the inner city physi…
- **Published:** 2015-05-18
- **Post:** https://tstngwtrs.blogspot.com/2015/05/bauhaus-museum-dessau.html

---

# Dynamo: Topography points (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bim, dynamo, topography
Extracting vertices from a Revit topography mesh would allow analyzing points data in stand-alone Dynamo, without having to access Dynamo's Revit functionality. First open the file with the topography mesh in Revit and then l aunch Dynamo from Revit. Topograph…
- **Published:** 2015-02-05
- **Post:** https://tstngwtrs.blogspot.com/2015/02/dynamo-topography-points.html

---

# For Everything A Reason (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, design competition, guggenhiem, helsinki, museum
100% Dynamo generated mass, based on which the BIM was developed. An easy and seemingly 'inuitively correct' design process The focus is on generating functional interior spaces (floor layout), i nstead of limiting Dynamo to just generating/creating geometry .…
- **Published:** 2014-12-13
- **Post:** https://tstngwtrs.blogspot.com/2014/12/concept-to-competition-entry-100-dynamo.html

---

# Swedavia Airport Innovation Challenge 2014 (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, airport, bim, computational design, dynamo, noise barrier
Computational / Algorithmic approach to designing a noise barrier.
- **Published:** 2014-11-18
- **Post:** https://tstngwtrs.blogspot.com/2014/11/swedavia-airport-innovation-challenge.html

---

# Surfaces from images (Blog)
Discipline: Digital, Ideas
Tags: blog, blogspot, testing waters, bim, dynamo, geometry, images
This was the result of the the process that began as described below..... I've been seriously exploring Dynamo for a few weeks now, after wanting to do so ever since I first read about it many months (or years?) ago. There have been many short lived attempts e…
- **Published:** 2013-09-13
- **Post:** https://tstngwtrs.blogspot.com/2013/09/surfaces-from-images.html

---

# Packaged Hygiene Cabinet (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, competition, concept, product design
A compact bathroom concept
- **Published:** 2013-06-16
- **Post:** https://tstngwtrs.blogspot.com/2013/06/packaged-hygiene-cabinet.html

---

# Street Smart (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, design competition, urban design
Can any one issue be considered to be the root of most problems associated with our streets? Bias towards vehicles and disregard towards pedestrians should be on top of the list. That is an old and oft repeated complaint, how is that going to solve any of our …
- **Published:** 2013-06-15
- **Post:** https://tstngwtrs.blogspot.com/2013/06/street-smart.html

---

# RAISE India Homes 2020 (Blog)
Discipline: Architecture, Ideas
Tags: blog, blogspot, testing waters, design competition, sustainable homes
Made it to the top 20 short list of this competition The panels ...
- **Published:** 2013-06-15
- **Post:** https://tstngwtrs.blogspot.com/2013/06/raise-india-homes-2020.html
