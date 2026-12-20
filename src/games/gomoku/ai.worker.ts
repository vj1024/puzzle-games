import { serveAI } from '../board-common/aiClient';
import { chooseGomokuMove } from './ai';

serveAI(chooseGomokuMove);
