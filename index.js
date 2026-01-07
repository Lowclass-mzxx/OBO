const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const fs = require('fs');
const path = './obo_db.json';

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

// Load or initialize database
let db = {};
if (fs.existsSync(path)) {
  db = JSON.parse(fs.readFileSync(path));
}

// Save DB helper
function saveDB() {
  fs.writeFileSync(path, JSON.stringify(db, null, 2));
}

// Initialize user data
function getUser(id) {
  if (!db[id]) {
    db[id] = {
      coins: 100,          // Start with 100 OBO
      animals: {},         // animalName: quantity
      lastDaily: 0,
      lastHunt: 0,
    };
    saveDB();
  }
  return db[id];
}

// Animal data for hunt command
const animals = [
  { name: 'Mouse', emoji: '🐁', chance: 40, reward: 10 },
  { name: 'Rabbit', emoji: '🐇', chance: 30, reward: 25 },
  { name: 'Fox', emoji: '🦊', chance: 20, reward: 50 },
  { name: 'Deer', emoji: '🦌', chance: 9, reward: 100 },
  { name: 'Dragon', emoji: '🐉', chance: 1, reward: 500 },
];

// Cooldowns in milliseconds
const DAILY_COOLDOWN = 24 * 60 * 60 * 1000; // 24 hours
const HUNT_COOLDOWN = 30 * 1000; // 30 seconds

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  const args = message.content.trim().split(/\s+/);
  const command = args.shift().toLowerCase();
  const user = getUser(message.author.id);

  // !bal - show balance
  if (command === '!bal') {
    const embed = new EmbedBuilder()
      .setTitle(`${message.author.username}'s OBO Balance`)
      .setDescription(`You have **${user.coins}** OBO coins.`)
      .setColor('#FFD700');
    message.channel.send({ embeds: [embed] });
  }

  // !daily - claim daily reward
  else if (command === '!daily') {
    const now = Date.now();
    if (now - user.lastDaily < DAILY_COOLDOWN) {
      const remaining = DAILY_COOLDOWN - (now - user.lastDaily);
      const hours = Math.floor(remaining / (60 * 60 * 1000));
      const minutes = Math.floor((remaining % (60 * 60 * 1000)) / (60 * 1000));
      return message.reply(`You already claimed your daily reward. Try again in ${hours}h ${minutes}m.`);
    }

    const reward = 100;
    user.coins += reward;
    user.lastDaily = now;
    saveDB();

    const embed = new EmbedBuilder()
      .setTitle('Daily Reward')
      .setDescription(`You claimed **${reward}** OBO coins!`)
      .setColor('#00FF00');
    message.channel.send({ embeds: [embed] });
  }

  // !give @user amount - give coins to others
  else if (command === '!give') {
    if (args.length < 2) return message.reply('Usage: !give @user amount');
    const target = message.mentions.users.first();
    if (!target) return message.reply('Please mention a user to give coins to.');
    const amount = parseInt(args[1]);
    if (isNaN(amount) || amount <= 0) return message.reply('Please specify a valid amount.');
    if (amount > user.coins) return message.reply("You don't have that many coins.");

    const targetUser = getUser(target.id);

    user.coins -= amount;
    targetUser.coins += amount;
    saveDB();

    message.channel.send(`${message.author} gave **${amount}** OBO coins to ${target}.`);
  }

  // !hunt - hunt animals
  else if (command === '!hunt') {
    const now = Date.now();
    if (now - user.lastHunt < HUNT_COOLDOWN) {
      const remaining = Math.ceil((HUNT_COOLDOWN - (now - user.lastHunt)) / 1000);
      return message.reply(`Please wait ${remaining} seconds before hunting again.`);
    }

    // Determine animal caught
    const roll = Math.random() * 100;
    let totalChance = 0;
    let caught = null;
    for (const animal of animals) {
      totalChance += animal.chance;
      if (roll <= totalChance) {
        caught = animal;
        break;
      }
    }

    if (!caught) return message.reply('You failed to catch any animal.');

    // Add animal to inventory
    user.animals[caught.name] = (user.animals[caught.name] || 0) + 1;
    user.coins += caught.reward;
    user.lastHunt = now;
    saveDB();

    const embed = new EmbedBuilder()
      .setTitle('Hunt Success!')
      .setDescription(`You caught a ${caught.emoji} **${caught.name}** and earned **${caught.reward}** OBO coins!`)
      .setColor('#FFA500');
    message.channel.send({ embeds: [embed] });
  }

  // !inventory - show animals
  else if (command === '!inventory') {
    const inv = user.animals;
    if (!inv || Object.keys(inv).length === 0) {
      return message.reply('Your inventory is empty. Go hunt some animals!');
    }
    let invText = '';
    for (const [name, qty] of Object.entries(inv)) {
      const animal = animals.find(a => a.name === name);
      if (!animal) continue;
      invText += `${animal.emoji} **${name}** x${qty}\n`;
    }

    const embed = new EmbedBuilder()
      .setTitle(`${message.author.username}'s Animal Inventory`)
      .setDescription(invText)
      .setColor('#00BFFF');
    message.channel.send({ embeds: [embed] });
  }

  // !sell <animal> <qty> - sell animals for coins
  else if (command === '!sell') {
    if (args.length < 2) return message.reply('Usage: !sell <animal> <quantity>');
    const animalName = args[0].charAt(0).toUpperCase() + args[0].slice(1).toLowerCase();
    const quantity = parseInt(args[1]);
    if (isNaN(quantity) || quantity <= 0) return message.reply('Please specify a valid quantity.');
    if (!user.animals[animalName] || user.animals[animalName] < quantity) {
      return message.reply(`You don't have enough ${animalName}s to sell.`);
    }
    const animal = animals.find(a => a.name === animalName);
    if (!animal) return message.reply('That animal does not exist.');

    const totalReward = animal.reward * quantity;
    user.animals[animalName] -= quantity;
    if (user.animals[animalName] <= 0) delete user.animals[animalName];
    user.coins += totalReward;
    saveDB();

    message.channel.send(`You sold **${quantity}** ${animal.emoji} ${animalName}(s) for **${totalReward}** OBO coins.`);
  }
});

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.login('YOUR_BOT_TOKEN_HERE');
