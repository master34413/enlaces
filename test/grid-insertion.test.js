import test from 'node:test';
import assert from 'node:assert/strict';
import { gridInsertion } from '../src/grid-insertion.js';
const grid = [
  { id:'a', left:0, top:0, width:300, height:336 },
  { id:'b', left:316, top:0, width:300, height:336 },
  { id:'c', left:0, top:352, width:300, height:336 },
  { id:'d', left:316, top:352, width:300, height:336 },
];
test('grid insertion distinguishes halves, gaps, rows and outer ends', () => {
  assert.deepEqual(gridInsertion(grid, 340, 200), {id:'b',after:false,axis:'inline'});
  assert.deepEqual(gridInsertion(grid, 580, 100), {id:'b',after:true,axis:'inline'});
  assert.deepEqual(gridInsertion(grid, 15, 500), {id:'c',after:false,axis:'inline'});
  assert.equal(gridInsertion(grid, 309, 150).after, false);
  assert.equal(gridInsertion(grid, 580, -20).id, 'a');
  assert.deepEqual(gridInsertion(grid, 1, 750), {id:'d',after:true,axis:'inline'});
  assert.equal(gridInsertion([], 0, 0), null);
  assert.deepEqual(gridInsertion(grid.slice(0,3),280,400), {id:'c',after:true,axis:'inline'});
});
test('single-column cards use the vertical midpoint', () => {
  const column = grid.filter(rect => rect.left===0);
  assert.deepEqual(gridInsertion(column, 280, 400), {id:'c',after:false,axis:'block'});
  assert.deepEqual(gridInsertion(column, 5, 650), {id:'c',after:true,axis:'block'});
});
test('an anchored system card does not make a multi-column draggable grid look like one column',()=>{
  const partial=grid.slice(1);
  assert.deepEqual(gridInsertion(partial,580,100),{id:'b',after:true,axis:'inline'});
  assert.deepEqual(gridInsertion(partial,15,500),{id:'c',after:false,axis:'inline'});
});
test('RTL respects reading order rather than visual left-to-right order', () => {
  const rtl = grid.map(rect=>({...rect,left:rect.left===0?316:0}));
  assert.deepEqual(gridInsertion(rtl, 570, 50, true), {id:'a',after:false,axis:'inline'});
  assert.deepEqual(gridInsertion(rtl, 330, 50, true), {id:'a',after:true,axis:'inline'});
  assert.deepEqual(gridInsertion(rtl, 10, 700, true), {id:'d',after:true,axis:'inline'});
});
