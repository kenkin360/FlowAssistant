var Conversation=Function.extend(Object, function () {
	var _=this(Conversation);
	Conversation=_[Conversation];

	function Conversation() {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_messages=[];
		$this.m_participants=new Set();
		$this.m_listeners=new Set();
		$this.m_turns=new Map();
		$this.m_waiting=new Map();
	}

	_['public'].AddParticipant=function (participant) {
		if (false===(participant instanceof Participant)) {
			throw new Error('A conversation member must be a Participant.');
		}
		_(this).m_participants.add(participant);
	};

	_['public'].GetParticipants=function () {
		return [..._(this).m_participants];
	};

	_['public'].GetMessages=function () {
		return _(this).m_messages;
	};

	_['protected'].Add=function (sender, content, parent) {
		let message=new Message(`${sender.Name}_${Date.now()}_${Math.random()}`, sender, content, new Date(), parent);
		_(this).m_messages=[..._(this).m_messages, message];
		return message;
	};

	_['public'].Clear=function () {
		let count=_(this).m_messages.length;
		_(this).m_messages=[];
		_(this).Notify();
		return count;
	};

	_['public'].IsConsulting=function (participant) {
		return null==participant?_(this).m_turns.size>0:_(this).m_turns.has(participant);
	};

	_['public'].Subscribe=function (listener) {
		let $this=_(this);
		$this.m_listeners.add(listener);
		try {
			listener();
		}
		catch (error) {
			ThrowHelper.Report(error, 'Subscriber failed:');
		}
		return () => $this.m_listeners.delete(listener);
	};

	_['protected'].Notify=function () {
		for (let listener of _(this).m_listeners) {
			try {
				listener();
			}
			catch (error) {
				ThrowHelper.Report(error, 'Subscriber failed:');
			}
		}
	};

	_['public'].Post=function (sender, content, parent) {
		if (false===_(this).m_participants.has(sender)) {
			throw new Error('Sender is not in this conversation.');
		}
		if (null!=parent) {
			if (false===_(this).m_messages.includes(parent)) {
				throw new Error('Parent is not in this conversation.');
			}
		}
		let message=_(this).Add(sender, content, parent);
		_(this).Notify();
		return message;
	};

	_['public'].Stop=function (participant) {
		let $this=_(this);
		let targets=null==participant?[...$this.m_turns.keys()]:[participant];
		for (let target of targets) {
			for (let turn of $this.m_turns.get(target)??[]) {
					turn.abort();
			}
			$this.m_turns.delete(target);
			$this.m_waiting.delete(target);
		}
		if (null==participant) {
			$this.m_waiting.clear();
		}
		$this.Notify();
	};

	_['public'].Receive=function (participant, inputs) {
		let $this=_(this);
		if (false===$this.m_participants.has(participant)) {
			throw new Error('Recipient is not in this conversation.');
		}
		if (false===Array.isArray(inputs)) {
			throw new Error('Inputs must be an array of messages.');
		}
		if (0===inputs.length) {
			return Promise.resolve();
		}
		if (false===inputs.every((entry) => $this.m_messages.includes(entry))) {
			throw new Error('Input is not in this conversation.');
		}
		let turn=new AbortController();
		let turns=$this.m_turns.get(participant)??new Set();
		$this.m_turns.set(participant, turns);
		turns.add(turn);
		let previous=$this.m_waiting.get(participant)??Promise.resolve();
		let work=previous.then(() => $this.DeliverAsync(participant, inputs, turn)).catch((error) => {
			if (false===turn.signal.aborted) {
				ThrowHelper.Report(error, 'Conversation error:');
			}
		}).finally(() => $this.CompleteTurn(participant, turns, turn, work));
		$this.m_waiting.set(participant, work);
		$this.Notify();
		return work;
	};

	_['protected'].DeliverAsync=async function (participant, inputs, turn) {
		if (true===turn.signal.aborted) {
			return;
		}
		let history=this.GetMessages();
		let index=history.indexOf(inputs.at(-1));
		let messages=index<0?history:history.filter((entry, position) => (position<=index)||(entry.Sender===participant));
		await participant.Process(inputs, messages, turn, (content) => this.Post(participant, content));
	};

	_['protected'].CompleteTurn=function (participant, turns, turn, work) {
		let $this=_(this);
		turns.delete(turn);
		if (0===turns.size) {
			if ($this.m_turns.get(participant)===turns) {
				$this.m_turns.delete(participant);
			}
		}
		if ($this.m_waiting.get(participant)===work) {
			$this.m_waiting.delete(participant);
		}
		$this.Notify();
	};

	_['public'].ReportResult=function (participant, event, value) {
		let $this=_(this);
		let previous=$this.m_waiting.get(participant)??Promise.resolve();
		let work=previous.then(() => participant.Notify(event, value, this.GetMessages(), null
			, (content) => this.Post(participant, content)))
			.catch((error) => ThrowHelper.Report(error, 'Conversation error:')).finally(() => {
				if ($this.m_waiting.get(participant)===work) {
					$this.m_waiting.delete(participant);
				}
			});
		$this.m_waiting.set(participant, work);
	};

	_['protected'].m_messages=null;
	_['protected'].m_participants=null;
	_['protected'].m_listeners=null;
	_['protected'].m_turns=null;
	_['protected'].m_waiting=null;
});
