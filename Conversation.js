var Conversation=Function.extend(Object, function () {
	var _=this(Conversation);
	Conversation=_[Conversation];

	function Conversation(modules, getImageService, getVideoService, createArtwork, invokeUi) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_modules=modules;
		$this.m_getImageService=getImageService;
		$this.m_getVideoService=getVideoService;
		$this.m_createArtwork=createArtwork;
		$this.m_invokeUi=invokeUi;
		$this.m_disposed=false;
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

	_['public'].Invoke=async function (name, args, previous) {
		let $this=_(this);
		if (true===name.startsWith('Workspace.')) {
			return $this.m_invokeUi(name, args, this);
		}
		if (null!=args?.TargetId) {
			$this.m_invokeUi('Workspace.SelectTarget', args.TargetId, this);
		}
		let artwork=this.TargetArtwork;
		if (true===artwork?.IsDisposed()) {
			artwork=null;
			this.TargetArtwork=null;
			this.IsTargetPinned=false;
		}
		let selected=artwork?.GetActiveMedia()??null;
		let image=selected instanceof Media.Image?await artwork.GetLegacyMedia(selected):null;
		let current=previous??artwork?.GetCurrentMedia()??null;
		let imageService=$this.m_getImageService();
		let media=current instanceof Media?current:imageService.GetAttachment(current);
		let artifact=current;
		if (media===selected) {
			artifact=image;
		}
		else if (null!=media) {
			artifact=null!=artwork?await artwork.GetLegacyMedia(media):media;
		}
		let input={image, artifact};
		let value;
		if (name==='ImageService.Generate') {
			value=await imageService.Generate(args, selected);
		}
		else if (name==='VideoService.Generate') {
			value=await $this.m_getVideoService().Generate(args, selected);
		}
		else if (true===name.startsWith('Conversation.')) {
			let method=name.split('.')[1];
			value=await this[method].call(this, args, input);
		}
		else if (true===name.startsWith('Modules.')) {
			let method=name.split('.')[1];
			value=await $this.m_modules[method].call($this.m_modules, args, input);
		}
		else {
			value=await $this.m_modules.InvokeAsync(name, args, input);
		}
		value=await imageService.CompleteInvocation(value, input, name);
		if (true===$this.m_disposed) {
			return null;
		}
		let attachment=imageService.GetAttachment(value);
		if (null!=attachment) {
			if (null===artwork) {
				artwork=$this.m_createArtwork();
				this.TargetArtwork=artwork;
				$this.m_invokeUi('Workspace.ShowArtwork', artwork, this);
			}
			artwork.Add(attachment);
		}
		return value;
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

	_['public'].Publish=function (sender, text, attachment) {
		let message=_(this).Add(sender, text, attachment);
		_(this).Notify();
		return message;
	};

	_['protected'].PublishResponse=function (participant, response, attachment) {
		if (true===_(this).m_disposed) {
			return;
		}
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

	_['public'].Dispose=function () {
		this.Stop();
		let $this=_(this);
		$this.m_disposed=true;
		$this.m_participants.clear();
		$this.m_listeners.clear();
		$this.m_messages=[];
		this.TargetArtwork=null;
		this.IsTargetPinned=false;
	};

	_['public'].Receive=function (sender, value, attachment, participant) {
		let $this=_(this);
		if (true===$this.m_disposed) {
			return Promise.resolve();
		}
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
				ThrowHelper.Report(error, 'Conversation error:');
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
			ThrowHelper.Report(error, 'Conversation error:');
		}
	};

	_['public'].ReportResult=function (participant, event, value) {
		let $this=_(this);
		if (true===$this.m_disposed) {
			return;
		}
		let previous=$this.m_waiting.get(participant)??Promise.resolve();
		let work=previous.then(() => $this.m_ready).then(() => $this.ProcessNotification(participant, event, value))
			.catch((error) => ThrowHelper.Report(error, 'Conversation error:')).finally(() => {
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

	_['public'].TargetArtwork=null;
	_['public'].IsTargetPinned=false;

	_['protected'].m_modules=null;
	_['protected'].m_getImageService=null;
	_['protected'].m_getVideoService=null;
	_['protected'].m_createArtwork=null;
	_['protected'].m_invokeUi=null;
	_['protected'].m_disposed=false;
	_['protected'].m_messages=null;
	_['protected'].m_participants=null;
	_['protected'].m_listeners=null;
	_['protected'].m_turns=null;
	_['protected'].m_waiting=null;
	_['protected'].m_ready=null;
});
