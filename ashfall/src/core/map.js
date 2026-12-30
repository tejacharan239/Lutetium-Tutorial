// Fixed facts about the map that several modules need. Absolute metres: X right, Z back, y up. "Up" on the map is -Z.
export const HALF=12000;           // the playable map is X,Z in [-12000, 12000]; open sea and haze beyond
export const TILE=400;             // streaming tile; tile (ix,iz) covers X in [ix*400,(ix+1)*400], centre at +200
export const RUNWAY={X:0,Z0:6400,Z1:3800,width:52,heading:0}; // take-off runs from Z0 towards -Z, straight at downtown (0,0)
export const AIRPORT={x0:-1000,x1:600,z0:3400,z1:6800};       // everything inside this rectangle belongs to src/airport; the world leaves it empty and flat (y=0)
export const SPAWN={X:0,Z:6250,y:0,heading:0,speed:0,ground:true};
export const AIR_SPAWN={X:0,Z:2600,y:180,heading:0,speed:190,ground:false}; // tests, and restarts in the air
export const SUN_AZ=.46;           // sunrise direction, radians to the right of -Z
export const inAirport=(X,Z,m=0)=>X>AIRPORT.x0-m&&X<AIRPORT.x1+m&&Z>AIRPORT.z0-m&&Z<AIRPORT.z1+m;
