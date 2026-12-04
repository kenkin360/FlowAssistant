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
		$this.m_ready=null;
	}

	_['public'].AddParticipant=function (participant) {
		_(this).m_participants.add(participant);
	};

	_['public'].GetParticipant=function () {
		return _(this).m_participants.values().next().value;
	};

	_['public'].GetMessages=function () {
		return _(this).m_messages;
	};

	_['protected'].Add=function (sender, text, attachment) {
		let message=new Message(`${sender}_${Date.now()}_${Math.random()}`, sender, text, new Date(), attachment);
		_(this).m_messages=[..._(this).m_messages, message];
		return message;
	};

	_['public'].Clear=function () {
		let count=_(this).m_messages.length;
		_(this).m_messages=[];
		_(this).Notify();
		return count;
	};

	_['public'].IsConsulting=function () {
		return _(this).m_turns.size>0;
	};

	_['public'].Subscribe=function (listener) {
		let $this=_(this);
		$this.m_listeners.add(listener);
		try {
			listener();
		}
		catch (error) {
			console.error('Subscriber failed:', error);
		}
		return () => $this.m_listeners.delete(listener);
	};

	_['protected'].Notify=function () {
		for (let listener of _(this).m_listeners) {
			try {
				listener();
			}
			catch (error) {
				console.error('Subscriber failed:', error);
			}
		}
	};

	_['public'].Publish=function (sender, text, attachment) {
		let message=_(this).Add(sender, text, attachment);
		_(this).Notify();
		return message;
	};

	_['protected'].PublishResponse=function (participant, response, attachment) {
		if (null==response) {
			return;
		}
		if (null==response.Reply) {
			if (null==attachment) {
				return;
			}
		}
		this.Publish(participant.Name, response.Reply??'', attachment);
	};

	_['public'].ReportError=function (error) {
		console.error('Conversation error:', error);
	};

	_['public'].Stop=function (participant) {
		let turns=_(this).m_turns;
		if (null!=participant) {
			for (let turn of turns.get(participant)??[]) {
				turn.abort();
			}
			turns.delete(participant);
			_(this).m_waiting.delete(participant);
		}
		else {
			for (let pending of turns.values()) {
				for (let turn of pending) {
					turn.abort();
				}
			}
			turns.clear();
			_(this).m_waiting.clear();
		}
		_(this).Notify();
	};

	_['public'].Receive=function (sender, value, attachment, participant) {
		let $this=_(this);
		let message=String(value??'').trim();
		let recipient=participant??this.GetParticipant();
		if ((''===message)||(null==recipient)) {
			return Promise.resolve();
		}
		let turn=new AbortController();
		let turns=$this.m_turns.get(recipient);
		if (null==turns) {
			turns=new Set(); $this.m_turns.set(recipient, turns);
		}
		turns.add(turn);
		let received=this.Publish(sender, message, attachment);
		let previous=$this.m_waiting.get(recipient)??Promise.resolve();
		let work=previous.then(async () => {
			await $this.m_ready;
			if (true===turn.signal.aborted) {
				return;
			}
			let history=this.GetMessages();
			let index=history.indexOf(received);
			let messages=index<0?history:history.filter((entry, position) => (position<=index)||(entry.Sender===recipient.Name));
			await recipient.Process(received, messages, turn, (response, resultAttachment) => _(this).PublishResponse(recipient, response, resultAttachment));
		}).catch((error) => {
			if (false===turn.signal.aborted) {
				this.ReportError(error);
			}
		}).finally(() => {
			turns.delete(turn);
			if (0===turns.size) {
				if ($this.m_turns.get(recipient)===turns) {
					$this.m_turns.delete(recipient);
				}
			}
			if ($this.m_waiting.get(recipient)===work) {
				$this.m_waiting.delete(recipient);
			}
			$this.Notify();
		});
		$this.m_waiting.set(recipient, work);
		return work;
	};

	_['public'].Start=function (language) {
		let $this=_(this);
		if (null==$this.m_ready) {
			$this.m_ready=$this.Initialize(language);
		}
		return $this.m_ready;
	};

	_['protected'].Initialize=async function (language) {
		let participant=this.GetParticipant();
		if (undefined===participant) {
			return;
		}
		try {
			let previous=this.GetMessages().length;
			await participant.Start(language, null
				, (response) => _(this).PublishResponse(participant, response)
				, (response, result) => {
					if (0===previous) {
						if (false===this.GetMessages().slice(previous).some((entry) => entry.Sender!==participant.Name)) {
							_(this).PublishResponse(participant, response, result);
						}
					}
				});
		}
		catch (error) {
			this.ReportError(error);
		}
	};

	_['public'].ReportResult=function (participant, event, value) {
		let $this=_(this);
		let previous=$this.m_waiting.get(participant)??Promise.resolve();
		let work=previous.then(() => $this.m_ready).then(() => $this.ProcessNotification(participant, event, value))
			.catch((error) => this.ReportError(error)).finally(() => {
				if ($this.m_waiting.get(participant)===work) {
					$this.m_waiting.delete(participant);
				}
			});
		$this.m_waiting.set(participant, work);
	};

	_['protected'].ProcessNotification=async function (participant, event, value) {
		await participant.Notify(event, value, this.GetMessages(), null
			, (response) => _(this).PublishResponse(participant, response)
			, (response, result) => _(this).PublishResponse(participant, response, result??value));
	};

	_['protected'].m_messages=null;
	_['protected'].m_participants=null;
	_['protected'].m_listeners=null;
	_['protected'].m_turns=null;
	_['protected'].m_waiting=null;
	_['protected'].m_ready=null;
});
